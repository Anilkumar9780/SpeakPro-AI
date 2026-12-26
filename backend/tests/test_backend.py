"""Automated tests for FlexSpeak AI backend."""

from __future__ import annotations

import io
import wave
import numpy as np
from fastapi.testclient import TestClient

from backend.analytics.fluency import analyze_fluency
from backend.ai.grammar_engine import compute_accessible_diff
from backend.main import app
from backend.pronunciation.pronunciation_service import evaluate_pronunciation_from_audio
from backend.services.hardware import detect_hardware, recommend_models
from backend.speech.vad_service import EnergyVAD

client = TestClient(app)


def test_hardware_detection_and_recommendations() -> None:
    specs = detect_hardware(".")
    assert specs.cpu_threads >= 1
    assert specs.ram_total_gb > 0
    rec = recommend_models(specs)
    assert rec["recommendations"]["llm_primary"] in ("qwen2.5:7b", "qwen2.5:3b", "qwen2.5:1.5b")
    assert rec["recommendations"]["vad_model"] == "silero-vad"


def test_fluency_analysis_metrics() -> None:
    text = "Umm I am actually working in React for for three years. It is great."
    res = analyze_fluency(
        text,
        duration_seconds=6.0,
        word_timestamps=[
            {"word": "Umm", "start": 0.0, "end": 0.3},
            {"word": "I", "start": 1.7, "end": 1.8},
        ],
    )
    assert res["word_count"] == 14
    assert res["filler_count"] >= 2
    assert "for" in res["repeated_words"]
    assert res["long_pause_count"] == 1
    assert res["wpm"] > 0


def test_accessible_grammar_diff() -> None:
    tokens = compute_accessible_diff(
        "I am working in React from three years",
        "I have been working with React for three years",
    )
    types = {t["type"] for t in tokens}
    assert "removed" in types
    assert "added" in types
    assert "equal" in types


def test_energy_vad_segmentation() -> None:
    vad = EnergyVAD(threshold=0.01, silence_ms=200, sample_rate=16000)
    # 0.5s loud sine wave + 0.3s silence
    t = np.linspace(0, 0.5, 8000, endpoint=False)
    tone = (np.sin(2 * np.pi * 440 * t) * 10000).astype(np.int16).tobytes()
    silence = np.zeros(4800, dtype=np.int16).tobytes()

    r1 = vad.process_chunk(tone)
    assert r1["is_speech"] is True
    r2 = vad.process_chunk(silence)
    assert r2["utterance"] is not None


def test_pronunciation_evaluation_does_not_fabricate() -> None:
    res = evaluate_pronunciation_from_audio(
        "We will verify the workflow",
        {
            "text": "We will verify the workflow",
            "duration_sec": 2.0,
            "avg_confidence": 0.91,
            "words": [
                {"word": "We", "start": 0.0, "end": 0.2, "probability": 0.95},
                {"word": "verify", "start": 0.5, "end": 1.0, "probability": 0.88},
            ],
        },
    )
    assert res["mismatched_words"] == []
    assert res["avg_recognition_confidence"] == 0.91
    assert "Indian accent" in res["disclaimer"]


def test_api_health_settings_vocab_dashboard_and_reports() -> None:
    with TestClient(app) as c:
        health = c.get("/api/health")
        assert health.status_code == 200
        assert health.json()["status"] == "ok"

        settings_res = c.get("/api/settings")
        assert settings_res.status_code == 200
        assert "llm_model" in settings_res.json()

        vocab_res = c.get("/api/vocabulary")
        assert vocab_res.status_code == 200
        assert len(vocab_res.json()) >= 5

        dash = c.get("/api/dashboard?period=weekly")
        assert dash.status_code == 200
        assert "summary" in dash.json()

        csv_res = c.get("/api/reports/export?format=csv&period=monthly")
        assert csv_res.status_code == 200
        assert "Speaking Minutes" in csv_res.text

        pdf_res = c.get("/api/reports/export?format=pdf&period=monthly")
        assert pdf_res.status_code == 200
        assert pdf_res.content.startswith(b"%PDF-1.4")


def test_tts_and_roadmap_and_websocket_voice() -> None:
    with TestClient(app) as c:
        tts_res = c.post("/api/tts/speak", json={"text": "Hello developer", "speed": 1.0})
        assert tts_res.status_code == 200
        assert tts_res.content[:4] == b"RIFF"

        adapt_res = c.post("/api/roadmap/adapt")
        assert adapt_res.status_code == 200
        assert "adapted_days" in adapt_res.json()

        with c.websocket_connect("/ws/voice") as ws:
            ready = ws.receive_json()
            assert ready["type"] == "ready"
            ws.send_json({"type": "config", "mode": "developer", "topic": "Code Review"})
            ack = ws.receive_json()
            assert ack["type"] == "config_ack"
            assert ack["session_id"] >= 1

            # Test live text_turn over WebSocket (hits live Ollama if running, or returns graceful error)
            ws.send_json({"type": "text_turn", "text": "I am working in React from three years."})
            seen_types = set()
            for _ in range(250):
                msg = ws.receive_json()
                seen_types.add(msg["type"])
                if msg["type"] in ("ai_complete", "error"):
                    break
            assert "status" in seen_types
            assert ("ai_complete" in seen_types) or ("error" in seen_types)


def test_v1_auth_device_pairing_and_revocation() -> None:
    import uuid

    with TestClient(app) as c:
        uname = f"dev_{uuid.uuid4().hex[:8]}"
        reg = c.post("/api/v1/auth/register", json={"username": uname, "password": "password123", "name": "Anil"})
        assert reg.status_code == 200
        tokens = reg.json()
        assert "access_token" in tokens

        login_res = c.post("/api/v1/auth/login", json={"username": uname, "password": "password123"})
        assert login_res.status_code == 200

        refresh_res = c.post("/api/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
        assert refresh_res.status_code == 200

        # Pairing flow
        code_res = c.post("/api/v1/devices/pairing-code")
        assert code_res.status_code == 200
        code = code_res.json()["pairing_code"]

        pair_res = c.post(
            "/api/v1/devices/pair",
            json={"pairing_code": code, "device_name": "Pixel 8", "platform": "android"},
        )
        assert pair_res.status_code == 200
        dev_id = pair_res.json()["device"]["id"]
        dev_token = pair_res.json()["tokens"]["access_token"]

        # Authenticated request with device token succeeds
        me_res = c.get("/api/v1/users/me", headers={"Authorization": f"Bearer {dev_token}"})
        assert me_res.status_code == 200

        # Revoke device and verify token is rejected
        rev_res = c.delete(f"/api/v1/devices/{dev_id}")
        assert rev_res.status_code == 200
        rejected = c.get("/api/v1/users/me", headers={"Authorization": f"Bearer {dev_token}"})
        assert rejected.status_code == 401


def test_v1_endpoints_sessions_quiz_analytics_and_system() -> None:
    with TestClient(app) as c:
        assert c.get("/api/v1/health").status_code == 200
        assert c.get("/api/v1/system/models").status_code == 200
        assert c.get("/api/v1/system/status").status_code == 200
        assert c.get("/api/v1/learning/recommendations").status_code == 200
        assert c.get("/api/v1/sessions?limit=5&offset=0").status_code == 200
        assert c.post("/api/v1/vocabulary/quiz", json={"count": 3}).status_code == 200
        assert c.get("/api/v1/analytics/daily").status_code == 200
        assert c.get("/api/v1/analytics/weekly").status_code == 200
        assert c.get("/api/v1/analytics/monthly").status_code == 200
        assert c.get("/api/v1/analytics/progress").status_code == 200
