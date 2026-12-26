"""Automated tests for AI Interview speech-caption sync, complete answer detection, state machine, and UI cleanup."""

from __future__ import annotations

import io
import math
import wave
import numpy as np
from fastapi.testclient import TestClient
from playwright.sync_api import sync_playwright
from scipy.signal import resample_poly

from backend.main import app
from backend.services.ai_interview_service import compute_wav_duration_and_word_timings
from backend.services.interview_turn_manager import (
    InterviewState,
    InterviewTurnManager,
    merge_transcript_segments,
)
from backend.speech.turn_detector import is_explicit_completion, is_thought_incomplete
from backend.speech.tts_service import tts_service

EDGE_PATH = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"


def _tts_pcm16(text: str, target_rms: float = 0.04) -> bytes:
    wav_bytes, _, _ = tts_service.synthesize_wav(text, speed=1.0)
    with wave.open(io.BytesIO(wav_bytes), "rb") as wf:
        sr = wf.getframerate()
        pcm = np.frombuffer(wf.readframes(wf.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0
    if sr != 16000:
        g = math.gcd(16000, sr)
        pcm = resample_poly(pcm, 16000 // g, sr // g).astype(np.float32)
    cur = float(np.sqrt(np.mean(pcm * pcm))) or 1e-6
    pcm = pcm * (target_rms / cur)
    return (np.clip(pcm, -1.0, 1.0) * 32767).astype(np.int16).tobytes()


def test_word_timings_and_duration_sync() -> None:
    text = "Can you explain how you manage caching in React?"
    wav, _, _ = tts_service.synthesize_wav(text, speed=1.0)
    dur, timings = compute_wav_duration_and_word_timings(wav, text)
    assert dur > 1.0
    assert len(timings) == len(text.split())
    assert timings[0]["startSec"] == 0.0
    assert abs(timings[-1]["endSec"] - dur) < 0.02


def test_interview_turn_manager_pauses_incomplete_thoughts_and_merging() -> None:
    tm = InterviewTurnManager()
    tm.set_state(InterviewState.WAITING_FOR_CANDIDATE)
    tm.start_new_question(question_id=1)

    # Test 11: Silence before speaking must NEVER submit an empty answer
    for _ in range(400):  # 8 seconds silence
        assert tm.on_silence_frame(20.0) == "wait"

    # Test 04 & 05: 1s and 2s pauses mid-answer -> continue listening
    tm.on_active_speech_frame(20.0)
    tm.on_speech_segment(b"\x01\x02" * 320, 600.0)
    tm.answer.partial_transcript = "We are using Redis for caching"
    for _ in range(100):  # 2000ms silence
        assert tm.on_silence_frame(20.0) == "wait"
    assert tm.state == InterviewState.CANDIDATE_THINKING

    # Test 06: 4s pause after incomplete sentence -> continue listening!
    tm.on_active_speech_frame(20.0)
    tm.on_speech_segment(b"\x01\x02" * 320, 700.0)
    tm.answer.partial_transcript = "We are using Redis for caching, and whenever the"
    assert is_thought_incomplete(tm.answer.partial_transcript)[0] is True
    saw_finalize_before_4s = False
    for _ in range(200):  # 4000ms silence
        act = tm.on_silence_frame(20.0)
        if act == "finalize":
            saw_finalize_before_4s = True
    assert saw_finalize_before_4s is False, "Finalized prematurely during 4s incomplete-thought pause!"

    # Test 08: Five separate segments merged cleanly without duplicates
    segs = [
        "We are using Redis for caching",
        "for caching and whenever the database gets updated",
        "updated we invalidate the corresponding cache key",
        "using a write-through pattern",
        "to avoid stale reads.",
    ]
    merged = ""
    for s in segs:
        merged = merge_transcript_segments(merged, s)
    assert merged.startswith("We are using Redis for caching and whenever")
    assert merged.endswith("to avoid stale reads.")
    assert merged.count("for caching") == 1

    # Test 09: Resuming speech during ANALYZING_ANSWER cancels back to CANDIDATE_SPEAKING
    tm.set_state(InterviewState.ANALYZING_ANSWER)
    tm.on_active_speech_frame(20.0)
    assert tm.state == InterviewState.CANDIDATE_SPEAKING

    # Test 10: Explicit spoken completion phrase
    assert is_explicit_completion("That's all from my side.") is True
    assert is_explicit_completion("That is my answer.") is True


def test_silence_cannot_resubmit_an_answer_while_ollama_is_generating() -> None:
    tm = InterviewTurnManager()
    tm.start_new_question(1)
    tm.set_state(InterviewState.GENERATING_NEXT_QUESTION)
    tm.answer.partial_transcript = "That is all."
    tm.answer.speech_duration_ms = 800
    tm.answer.is_answer_complete = True
    for _ in range(500):
        assert tm.on_silence_frame(20) == "wait"
    assert tm.state == InterviewState.GENERATING_NEXT_QUESTION
    tm.on_active_speech_frame(20)
    assert not tm.answer.is_answer_complete


def test_websocket_no_pre_audio_tokens_and_chunk_metadata() -> None:
    with TestClient(app) as c:
        res = c.post(
            "/api/v1/interviews",
            json={
                "candidate_name": "Anil",
                "interview_type": "Technical Interview",
                "target_role": "Full Stack Developer",
                "primary_skills": ["React.js", "Redis"],
                "difficulty": "Intermediate",
                "duration_minutes": 15,
                "focus_mode": "practice",
            },
        )
        iid = res.json()["id"]

        with c.websocket_connect(f"/ws/interviews/{iid}") as ws:
            assert ws.receive_json()["type"] == "ready"
            chunks = []
            saw_ai_token = False
            for _ in range(80):
                m = ws.receive_json()
                if m["type"] == "ai_token":
                    saw_ai_token = True
                elif m["type"] == "ai_audio_chunk":
                    assert m.get("questionId") is not None
                    assert m.get("generationId")
                    assert m.get("chunkId")
                    assert m.get("audioDuration", 0) > 0
                    assert isinstance(m.get("wordTimings"), list)
                    chunks.append(m)
                elif m["type"] == "ai_complete":
                    break
            assert not saw_ai_token, "ai_token should not be emitted before synchronized audio chunks"
            assert len(chunks) >= 1

        c.delete(f"/api/v1/interviews/{iid}")


def test_interview_session_ui_removed_controls() -> None:
    with TestClient(app) as c:
        res = c.post(
            "/api/v1/interviews",
            json={
                "candidate_name": "Anil",
                "interview_type": "Technical Interview",
                "target_role": "Full Stack Developer",
                "duration_minutes": 15,
                "focus_mode": "practice",
            },
        )
        iid = res.json()["id"]

    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=EDGE_PATH, headless=True)
        page = browser.new_page()
        page.goto(f"http://127.0.0.1:3000/ai-interview/session/{iid}", wait_until="networkidle")
        body = page.inner_text("body")
        assert "Repeat Question" not in body
        assert page.locator("input[placeholder*='type your answer']").count() == 0
        assert page.get_by_role("button", name="Send").count() == 0
        assert "End Interview" in body
        browser.close()

    with TestClient(app) as c:
        c.delete(f"/api/v1/interviews/{iid}")


def test_hr_and_tech_opening_question_ignores_startup_mic_noise() -> None:
    rng = np.random.default_rng(123)
    startup_noise = (np.clip(rng.normal(0, 0.02, 320), -1, 1) * 32767).astype(np.int16).tobytes()

    with TestClient(app) as c:
        for itype, role in [("HR Interview", "Full Stack Developer"), ("Technical Interview", "Backend Engineer")]:
            res = c.post(
                "/api/v1/interviews",
                json={
                    "candidate_name": "Anil",
                    "interview_type": itype,
                    "target_role": role,
                    "difficulty": "Intermediate",
                    "duration_minutes": 15,
                    "focus_mode": "practice",
                },
            )
            iid = res.json()["id"]
            with c.websocket_connect(f"/ws/interviews/{iid}") as ws:
                assert ws.receive_json()["type"] == "ready"
                # Stream startup mic noise BEFORE Question 1 is delivered -> must NOT trigger ANALYZING_ANSWER
                for _ in range(15):
                    ws.send_bytes(startup_noise)
                states_seen = []
                got_q = False
                for _ in range(80):
                    m = ws.receive_json()
                    if m["type"] == "state_change":
                        states_seen.append(m["state"])
                    elif m["type"] == "ai_complete":
                        got_q = True
                        assert len(m["question_text"]) > 10
                        break
                assert got_q, f"{itype} failed to generate opening question"
                assert "ANALYZING_ANSWER" not in states_seen, "Startup noise wrongly triggered ANALYZING_ANSWER"
            c.delete(f"/api/v1/interviews/{iid}")
