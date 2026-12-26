"""Tests for Silero VAD noise rejection, playback-aware echo suppression, quiet speech, and local speaker verification."""

from __future__ import annotations

import io
import math
import wave
from pathlib import Path
import numpy as np
from scipy.signal import resample_poly

from backend.speech.speaker_verifier import LocalSpeakerVerifier
from backend.speech.tts_service import tts_service
from backend.speech.vad_service import AdaptiveSmartVAD


def _load_tts_pcm16(text: str, voice: str = "af_heart", target_rms: float = 0.04) -> bytes:
    wav_bytes, _, _ = tts_service.synthesize_wav(text, speed=1.0, voice=voice)
    with wave.open(io.BytesIO(wav_bytes), "rb") as wf:
        sr = wf.getframerate()
        pcm = np.frombuffer(wf.readframes(wf.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0
    if sr != 16000:
        g = math.gcd(16000, sr)
        pcm = resample_poly(pcm, 16000 // g, sr // g).astype(np.float32)
    cur_rms = float(np.sqrt(np.mean(pcm * pcm))) or 1e-6
    pcm = pcm * (target_rms / cur_rms)
    return (np.clip(pcm, -1.0, 1.0) * 32767).astype(np.int16).tobytes()


def _stream_chunks(vad: AdaptiveSmartVAD, pcm_bytes: bytes, ai_speaking: bool = False) -> tuple[int, bytes | None]:
    frame_bytes = 640  # 20ms at 16kHz
    speech_hits = 0
    utterance = None
    for i in range(0, len(pcm_bytes), frame_bytes):
        chunk = pcm_bytes[i : i + frame_bytes]
        if len(chunk) < frame_bytes:
            break
        res = vad.process_chunk(chunk, ai_speaking=ai_speaking)
        if res["is_speech"]:
            speech_hits += 1
        if res["utterance"] is not None:
            utterance = res["utterance"]
    return speech_hits, utterance


def test_silero_rejects_silence_fan_keyboard_and_music() -> None:
    vad = AdaptiveSmartVAD(base_threshold=0.005, normal_silence_ms=700, use_silero=True)
    rng = np.random.default_rng(7)

    # 1. Complete silence (2s)
    silence = np.zeros(32000, dtype=np.int16).tobytes()
    hits, utt = _stream_chunks(vad, silence)
    assert hits == 0 and utt is None

    # 2. Fan noise (RMS ~0.010, 2s)
    vad.reset_all()
    fan = (np.clip(rng.normal(0, 0.010, 32000), -1, 1) * 32767).astype(np.int16).tobytes()
    hits, utt = _stream_chunks(vad, fan)
    assert utt is None, f"Fan noise triggered false utterance ({hits} hits)"

    # 3. Keyboard typing clicks
    vad.reset_all()
    kb = np.zeros(32000, dtype=np.float32)
    for pos in [1200, 4800, 9600, 14000, 21000, 27000]:
        kb[pos : pos + 80] = rng.normal(0, 0.14, 80)
    kb_pcm = (np.clip(kb, -1, 1) * 32767).astype(np.int16).tobytes()
    hits, utt = _stream_chunks(vad, kb_pcm)
    assert utt is None, f"Keyboard clicks triggered false utterance ({hits} hits)"

    # 4. Background music / chord tones (RMS ~0.025)
    vad.reset_all()
    t = np.linspace(0, 2.0, 32000, endpoint=False)
    music = (0.015 * np.sin(2 * np.pi * 261.6 * t) + 0.015 * np.sin(2 * np.pi * 329.6 * t) + 0.015 * np.sin(2 * np.pi * 392.0 * t))
    music_pcm = (np.clip(music, -1, 1) * 32767).astype(np.int16).tobytes()
    hits, utt = _stream_chunks(vad, music_pcm)
    assert utt is None, f"Background music triggered false utterance ({hits} hits)"


def test_quiet_speech_detected_and_speaker_echo_suppressed() -> None:
    vad = AdaptiveSmartVAD(base_threshold=0.005, normal_silence_ms=600, use_silero=True)

    # 5. Quiet user speech (RMS 0.0065) -> MUST be detected cleanly
    quiet_speech = _load_tts_pcm16("Hello, I am practicing my English speaking today.", target_rms=0.0065)
    tail = np.zeros(16000 * 2, dtype=np.int16).tobytes()  # 1s trailing silence
    hits, utt = _stream_chunks(vad, quiet_speech + tail, ai_speaking=False)
    assert hits >= 10, f"Quiet speech missed (hits={hits})"
    assert utt is not None, "Quiet speech did not produce an utterance"

    # 6. Laptop speaker echo while AI is speaking (low leaked echo RMS 0.012) -> MUST NOT barge in
    vad.reset_all()
    echo_leak = _load_tts_pcm16("Hey! How was your day?", target_rms=0.012)
    hits_echo, utt_echo = _stream_chunks(vad, echo_leak, ai_speaking=True)
    assert hits_echo == 0 and utt_echo is None, f"Speaker echo triggered false barge-in ({hits_echo} hits)"

    # 7. Genuine loud user interruption while AI is speaking (RMS 0.055) -> MUST barge in!
    vad.reset_all()
    barge = _load_tts_pcm16("Wait, I want to ask something else.", target_rms=0.055)
    hits_barge, _ = _stream_chunks(vad, barge, ai_speaking=True)
    assert hits_barge >= 3, f"Genuine user interruption was blocked (hits={hits_barge})"


def test_optional_local_speaker_verification(tmp_path: Path) -> None:
    verifier = LocalSpeakerVerifier(profile_path=tmp_path / "speaker_profile.json")
    assert verifier.is_active() is False

    enroll_audio = _load_tts_pcm16("My name is Anil and I am a software developer.", voice="am_adam", target_rms=0.04)
    same_speaker = _load_tts_pcm16("Today I worked on my React application.", voice="am_adam", target_rms=0.04)
    other_speaker = _load_tts_pcm16("Could you pass me the water bottle please?", voice="af_heart", target_rms=0.04)

    status = verifier.enroll(enroll_audio, consent=True)
    assert status["enrolled"] is True and status["enabled"] is True

    ok_same, sim_same = verifier.verify(same_speaker)
    ok_other, sim_other = verifier.verify(other_speaker)
    assert ok_same is True, f"Enrolled speaker rejected (sim={sim_same})"
    assert sim_same > sim_other, f"Expected same speaker ({sim_same}) > other ({sim_other})"

    verifier.delete_profile()
    assert verifier.status()["enrolled"] is False


def test_short_words_yes_no_preserved_and_mouse_clicks_rejected() -> None:
    vad = AdaptiveSmartVAD(base_threshold=0.005, normal_silence_ms=600, use_silero=True)
    tail = np.zeros(int(16000 * 2.2), dtype=np.int16).tobytes()

    for word in ("Yes.", "No.", "Okay."):
        vad.reset_all()
        w_pcm = _load_tts_pcm16(word, target_rms=0.03)
        hits, utt = _stream_chunks(vad, w_pcm + tail, ai_speaking=False)
        assert hits >= 5 and utt is not None, f"Short genuine word {word!r} was dropped (hits={hits})"

    # Mouse clicks / door thuds (short 40ms transient impulses)
    vad.reset_all()
    rng = np.random.default_rng(99)
    clicks = np.zeros(32000, dtype=np.float32)
    for pos in [2000, 12000, 22000]:
        clicks[pos : pos + 64] = rng.normal(0, 0.25, 64)
    hits_c, utt_c = _stream_chunks(vad, (np.clip(clicks, -1, 1) * 32767).astype(np.int16).tobytes())
    assert utt_c is None, f"Mouse clicks triggered false utterance ({hits_c} hits)"


def test_websocket_generation_ids_and_chunk_ids_unique() -> None:
    from fastapi.testclient import TestClient
    from backend.main import app

    with TestClient(app) as c:
        with c.websocket_connect("/ws/voice") as ws:
            assert ws.receive_json()["type"] == "ready"
            ws.send_json({"type": "config", "mode": "friendly", "auto_greet": True})
            chunks = []
            for _ in range(25):
                m = ws.receive_json()
                if m["type"] == "ai_audio_chunk":
                    assert m.get("generation_id"), "Missing generation_id"
                    assert m.get("audio_chunk_id"), "Missing audio_chunk_id"
                    assert m.get("session_id") is not None
                    chunks.append(m["audio_chunk_id"])
                elif m["type"] == "ai_complete":
                    break
            assert len(chunks) >= 1 and len(chunks) == len(set(chunks))

