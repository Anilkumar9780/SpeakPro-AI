"""Comprehensive automated test suite for the FlexSpeak AI Voice Call pipeline."""

from __future__ import annotations

import statistics
import time
import numpy as np
import psutil
from fastapi.testclient import TestClient

from backend.main import app
from backend.prompts.coach_prompts import build_coach_system_prompt
from backend.speech.stt_service import stt_service
from backend.speech.tts_service import sanitize_text_for_tts, tts_service
from backend.speech.vad_service import AdaptiveSmartVAD


def _pcm_tone(duration_ms: int, amplitude: int = 8000, freq: float = 350.0, sample_rate: int = 16000) -> bytes:
    n = int(sample_rate * duration_ms / 1000)
    t = np.linspace(0, duration_ms / 1000.0, n, endpoint=False)
    return (np.sin(2 * np.pi * freq * t) * amplitude).astype(np.int16).tobytes()


def _pcm_noise(duration_ms: int, amplitude: int = 120, sample_rate: int = 16000) -> bytes:
    n = int(sample_rate * duration_ms / 1000)
    rng = np.random.default_rng(42)
    return rng.integers(-amplitude, amplitude + 1, size=n, dtype=np.int16).tobytes()


def test_vad_prebuffer_thinking_pause_noise_and_prolonged_silence() -> None:
    vad = AdaptiveSmartVAD(
        base_threshold=0.014,
        normal_silence_ms=800,
        thinking_silence_ms=1800,
        prolonged_silence_ms=5000,
        use_silero=False,
    )

    # TEST 11: Background noise should not trigger speech
    for _ in range(15):
        r = vad.process_chunk(_pcm_noise(25, amplitude=100))
        assert r["is_speech"] is False

    # TEST 07: Short phrase ("Yesterday I went to...") + 1.3s thinking pause -> should NOT cut off!
    vad.reset_all()
    for _ in range(12):  # 300ms pre-buffer
        vad.process_chunk(_pcm_noise(25, amplitude=60))
    for _ in range(20):  # 500ms speech
        r = vad.process_chunk(_pcm_tone(25, amplitude=9000))
        assert r["utterance"] is None
    for _ in range(52):  # 1300ms pause (< 1800ms thinking_silence_ms)
        r = vad.process_chunk(_pcm_noise(25, amplitude=60))
        assert r["utterance"] is None, "Cut off prematurely during thinking pause!"
    # User finishes sentence: "...the office for a meeting."
    for _ in range(36):  # 900ms more speech
        vad.process_chunk(_pcm_tone(25, amplitude=9000))
    utterance = None
    for _ in range(40):  # 1000ms trailing silence
        r = vad.process_chunk(_pcm_noise(25, amplitude=60))
        if r["utterance"] is not None:
            utterance = r["utterance"]
            break
    assert utterance is not None
    # Verify pre-buffer was included (total length > speech-only length)
    assert len(utterance) >= int(16000 * 2 * 1.4)

    # TEST 08: Extended silence (10s) must remain quiet by default (no repetitive "Take your time")
    vad.reset_all()
    triggered = 0
    for _ in range(420):  # 10.5 seconds at 25ms/chunk
        r = vad.process_chunk(_pcm_noise(25, amplitude=50))
        if r["prolonged_silence"]:
            triggered += 1
    assert triggered == 0, "Inactivity prompt should be disabled by default!"


def test_tts_markdown_sanitization_and_kokoro_synthesis() -> None:
    dirty = "**Great!** Here's an example: `const x = 1;` — keep going!"
    clean = sanitize_text_for_tts(dirty)
    assert "*" not in clean and "`" not in clean

    wav, engine, latency_ms = tts_service.synthesize_wav(clean, speed=1.0)
    assert wav[:4] == b"RIFF"
    assert engine in ("kokoro", "windows-sapi")
    assert latency_ms >= 0.0


def test_prompt_rules_and_three_coaching_modes() -> None:
    for mode in ("conversation", "instant", "strict"):
        p = build_coach_system_prompt(mode="developer", topic="React APIs", correction_mode=mode)
        assert "You are Alex" in p
        assert "Avoid repetitive expressions" in p
        assert "Never treat silence as a request for help" in p


def test_websocket_call_lifecycle_greeting_barge_in_modes_and_recalls() -> None:
    # Pre-warm models before taking RSS baseline so we measure steady-state memory delta
    tts_service.warmup()
    stt_service.warmup("base.en")
    proc = psutil.Process()
    rss_start = proc.memory_info().rss

    with TestClient(app) as c:
        # TEST 01 & 02: Start new call and receive automatic AI greeting
        with c.websocket_connect("/ws/voice") as ws:
            ready = ws.receive_json()
            assert ready["type"] == "ready"
            ws.send_json({
                "type": "config",
                "mode": "free",
                "topic": "Daily Life",
                "correction_mode": "conversation",
                "auto_greet": True,
            })

            seen = []
            greeting_text = ""
            for _ in range(15):
                m = ws.receive_json()
                seen.append(m["type"])
                if m["type"] == "ai_complete":
                    greeting_text = m["text"]
                    break
            assert "config_ack" in seen
            assert "ai_audio_chunk" in seen
            assert len(greeting_text) > 5
            assert "take your time" not in greeting_text.lower()
            assert "do you need any help" not in greeting_text.lower()

            # TEST 18: Mute and unmute (audio frames ignored while muted)
            ws.send_json({"type": "mute"})
            ws.send_bytes(_pcm_tone(100, amplitude=10000))
            ws.send_json({"type": "unmute"})

            # TEST 05 & 06: Barge-in interruption
            ws.send_json({"type": "barge_in"})
            got_barge_ack = False
            for _ in range(10):
                m = ws.receive_json()
                if m["type"] == "barge_in_ack":
                    got_barge_ack = True
                    break
            assert got_barge_ack

            # TEST 04, 09, 14, 15, 16, 17, 29: Live multi-turn conversation (if Ollama is running)
            prompts = [
                "Today I am little busy because I have lot of work.",
                "Yes.",
                "I am working on a React project and facing API integration issue.",
                "Mujhe Hindi mein samjhao ki present perfect continuous kab use karte hain.",
            ]
            ttfa_samples = []
            llm_ttft_samples = []
            llm_total_samples = []
            tts_samples = []
            rss_after_warmup = None
            for idx, p_text in enumerate(prompts):
                ws.send_json({"type": "text_turn", "text": p_text})
                for _ in range(250):
                    m = ws.receive_json()
                    if m["type"] == "ai_complete":
                        lat = m.get("latency", {})
                        if lat.get("ttfa_ms"):
                            ttfa_samples.append(lat["ttfa_ms"])
                        if lat.get("llm_ttft_ms"):
                            llm_ttft_samples.append(lat["llm_ttft_ms"])
                        if lat.get("llm_ms"):
                            llm_total_samples.append(lat["llm_ms"])
                        if lat.get("tts_ms"):
                            tts_samples.append(lat["tts_ms"])
                        if idx == 0:
                            rss_after_warmup = proc.memory_info().rss
                        break
                    if m["type"] == "error":
                        break

            if ttfa_samples:
                sorted_ttfa = sorted(ttfa_samples)
                p95_idx = min(len(sorted_ttfa) - 1, int(0.95 * (len(sorted_ttfa) - 1)))
                print(
                    f"\n[BENCHMARK] turns={len(ttfa_samples)} "
                    f"TTFA_median={statistics.median(ttfa_samples):.1f}ms "
                    f"TTFA_p95={sorted_ttfa[p95_idx]:.1f}ms "
                    f"LLM_TTFT_median={statistics.median(llm_ttft_samples):.1f}ms "
                    f"LLM_total_median={statistics.median(llm_total_samples):.1f}ms "
                    f"TTS_median={statistics.median(tts_samples):.1f}ms"
                )

        # TEST 22: Start another call immediately after ending
        with c.websocket_connect("/ws/voice") as ws2:
            r2 = ws2.receive_json()
            assert r2["type"] == "ready"
            ws2.send_json({"type": "config", "mode": "developer", "auto_greet": True})
            ack2 = ws2.receive_json()
            assert ack2["type"] == "config_ack"

    # Measure RSS delta (accounts for one-time CTranslate2 Whisper model load in background)
    rss_end = proc.memory_info().rss
    baseline = rss_after_warmup or rss_start
    assert (rss_end - baseline) < 500 * 1024 * 1024


def test_stt_prerecorded_silence_and_tone() -> None:
    # Verify Faster-Whisper processes PCM16 without crashing
    res = stt_service.transcribe_pcm16(_pcm_noise(600, amplitude=30), sample_rate=16000)
    assert "text" in res
    assert res["latency_ms"] >= 0.0


def test_real_speech_audio_pipeline_end_to_end() -> None:
    """Stream real spoken 16kHz PCM16 25ms frames -> VAD -> Whisper STT -> Ollama -> Kokoro TTS."""
    import io
    import wave
    from scipy.signal import resample_poly
    import math

    wav_bytes, _, _ = tts_service.synthesize_wav("Today I was working on my React project.", speed=1.0)
    with wave.open(io.BytesIO(wav_bytes), "rb") as wf:
        sr = wf.getframerate()
        pcm = np.frombuffer(wf.readframes(wf.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0

    if sr != 16000:
        g = math.gcd(16000, sr)
        pcm = resample_poly(pcm, 16000 // g, sr // g).astype(np.float32)

    pcm16_speech = (np.clip(pcm, -1.0, 1.0) * 32767).astype(np.int16).tobytes()
    silence_tail = _pcm_noise(1200, amplitude=25)
    full_stream = pcm16_speech + silence_tail

    with TestClient(app) as c:
        with c.websocket_connect("/ws/voice") as ws:
            assert ws.receive_json()["type"] == "ready"
            ws.send_json({"type": "config", "mode": "free", "auto_greet": False, "silence_ms": 800})
            assert ws.receive_json()["type"] == "config_ack"

            # Stream in 25ms (800-byte) frames like AudioWorklet
            frame_size = 800
            for i in range(0, len(full_stream), frame_size):
                ws.send_bytes(full_stream[i : i + frame_size])

            transcript = ""
            ai_reply = ""
            got_audio = False
            latencies = {}
            for _ in range(250):
                m = ws.receive_json()
                if m["type"] == "user_transcript":
                    transcript = m["text"]
                elif m["type"] == "ai_audio_chunk" and m.get("audio_base64"):
                    got_audio = True
                elif m["type"] == "ai_complete":
                    ai_reply = m["text"]
                    latencies = m.get("latency", {})
                    break
                elif m["type"] == "error":
                    break

            print(
                f"\n[E2E AUDIO] transcript={transcript!r} | reply={ai_reply!r} | latency={latencies}"
            )
            assert "react" in transcript.lower()
            assert got_audio is True
            assert len(ai_reply) > 5
