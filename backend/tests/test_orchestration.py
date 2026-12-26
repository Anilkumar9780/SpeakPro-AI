"""Tests for Multi-Model AI Orchestration: ModelManager, ModelRouting, AIOrchestrator, and Prepared Interview Intro."""

from __future__ import annotations

import asyncio
import time
from fastapi.testclient import TestClient

from backend.main import app
from backend.orchestration.model_manager import ModelManager
from backend.orchestration.model_routing import ModelRoutingConfig
from backend.orchestration.orchestrator import AIOrchestrator, TaskPriority


def test_model_routing_configuration_and_updates() -> None:
    cfg = ModelRoutingConfig()
    assert cfg.get_model_name("conversation") == "qwen3.5:4b"
    assert cfg.get_model_name("interview") == "qwen3.5:4b"
    assert cfg.get_model_name("embeddings") == "qwen3-embedding:0.6b"
    assert cfg.get("embeddings").allow_during_call is False

    updated = cfg.update_route("grammar", "qwen3.5:2b", "gpu")
    assert updated["model_name"] == "qwen3.5:2b"
    assert cfg.get_model_name("grammar") == "qwen3.5:2b"


def test_model_manager_vram_eviction_guard() -> None:
    mgr = ModelManager()
    specs = mgr.hardware_specs()
    assert specs.cpu_cores >= 1
    assert specs.ram_total_gb > 1.0

    mgr._primary_gpu_llm = "qwen3.5:4b"
    mgr.register_call_session("voice:test")
    assert mgr.can_run_gpu_model("qwen3.5:4b") is True
    assert mgr.can_run_gpu_model("qwen3-embedding:0.6b") is False

    mgr.unregister_call_session("voice:test")
    assert mgr.can_run_gpu_model("qwen3-embedding:0.6b") is True


def test_orchestrator_priority_deferral_and_deduplication() -> None:
    async def _run() -> None:
        orch = AIOrchestrator()
        assert orch.start_realtime_turn("turn:1") is True
        assert orch.start_realtime_turn("turn:1") is False  # duplicate blocked
        assert orch.status_snapshot()["stats"]["duplicate_requests_blocked"] == 1

        ran_bg = []

        async def _bg_task() -> None:
            ran_bg.append(time.perf_counter())

        orch.submit_background(TaskPriority.P5_BACKGROUND_GRAMMAR, "g1", _bg_task)
        await asyncio.sleep(0.25)
        # Background task must be deferred while realtime turn is active!
        assert len(ran_bg) == 0
        assert orch.status_snapshot()["stats"]["background_tasks_deferred"] >= 1

        orch.end_realtime_turn("turn:1")
        await asyncio.sleep(0.35)
        assert len(ran_bg) == 1
        assert orch.status_snapshot()["stats"]["background_tasks_completed"] == 1

    asyncio.run(_run())


def test_prepared_interview_opening_under_one_second() -> None:
    with TestClient(app) as c:
        res = c.post(
            "/api/v1/interviews",
            json={
                "candidate_name": "Anil",
                "interview_type": "Technical Interview",
                "target_role": "Full Stack Developer",
                "difficulty": "Senior",
                "duration_minutes": 15,
                "focus_mode": "practice",
            },
        )
        assert res.status_code == 200
        iid = res.json()["id"]

        # Prepare during device-check/setup
        prep = c.post(f"/api/v1/interviews/{iid}/prepare")
        assert prep.status_code == 200
        assert prep.json()["ready"] is True

        # Measure WebSocket startup to first audible chunk (< 1000ms target!)
        t0 = time.perf_counter()
        with c.websocket_connect(f"/ws/interviews/{iid}") as ws:
            first_audio_ms = None
            is_prepared = False
            for _ in range(20):
                m = ws.receive_json()
                if m["type"] == "ai_audio_chunk":
                    first_audio_ms = (time.perf_counter() - t0) * 1000
                    is_prepared = bool(m.get("prepared"))
                    assert len(m.get("audio_base64", "")) > 1000
                    assert isinstance(m.get("wordTimings"), list)
                elif m["type"] == "ai_complete":
                    break
            print(f"\n[PREPARED INTRO STARTUP] first_audio_ms={first_audio_ms:.1f}ms prepared={is_prepared}")
            assert is_prepared is True
            assert first_audio_ms is not None and first_audio_ms < 1000.0

        # System orchestration endpoint
        orch_resp = c.get("/api/v1/system/orchestration")
        assert orch_resp.status_code == 200
        assert orch_resp.json()["stats"]["prepared_intros_used"] >= 1

        c.delete(f"/api/v1/interviews/{iid}")
