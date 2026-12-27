"""Central AIOrchestrator with 6-level priority queues, bounded concurrency, background deferral, and prepared interview intro cache."""

from __future__ import annotations

import asyncio
import base64
import re
from dataclasses import dataclass, field
from enum import IntEnum
import time
from typing import Any, Awaitable, Callable

from backend.database.account_data import account_id
from backend.ai.ollama_client import ollama_client
from backend.orchestration.model_manager import model_manager
from backend.orchestration.model_routing import model_routing
from backend.orchestration.services import (
    interview_intelligence_service,
    speech_synthesis_service,
)


class TaskPriority(IntEnum):
    P1_SPEECH_DETECTION = 1
    P2_SPEECH_RECOGNITION = 2
    P3_REALTIME_LLM = 3
    P4_VOICE_SYNTHESIS = 4
    P5_BACKGROUND_GRAMMAR = 5
    P6_MEMORY_AND_REPORTS = 6


@dataclass(order=True)
class _QueuedTask:
    priority: int
    seq: int
    task_id: str = field(compare=False)
    coro_factory: Callable[[], Awaitable[Any]] = field(compare=False)
    created_at: float = field(default_factory=time.perf_counter, compare=False)


class AIOrchestrator:
    """Coordinates real-time vs. background AI tasks without blocking voice latency."""

    def __init__(self, max_bg_queue: int = 32) -> None:
        self._bg_queue: asyncio.PriorityQueue[_QueuedTask] = asyncio.PriorityQueue(maxsize=max_bg_queue)
        self._bg_worker_task: asyncio.Task | None = None
        self._active_bg_inflight: asyncio.Task | None = None
        self._last_realtime_end: float = -10.0
        self._seq = 0
        self._active_realtime_turns = 0
        self._inflight_keys: set[str] = set()
        self._prepared_intros: dict[tuple, dict[str, Any]] = {}
        self._stats: dict[str, Any] = {
            "realtime_turns_completed": 0,
            "background_tasks_completed": 0,
            "background_tasks_deferred": 0,
            "duplicate_requests_blocked": 0,
            "prepared_intros_used": 0,
        }

    def start_realtime_turn(self, turn_key: str) -> bool:
        """Register a real-time turn; returns False if duplicate inflight key."""
        if turn_key in self._inflight_keys:
            self._stats["duplicate_requests_blocked"] += 1
            return False
        self._inflight_keys.add(turn_key)
        self._active_realtime_turns += 1
        # Preempt any running background LLM job so Priority 3 real-time speech never queues behind it
        if self._active_bg_inflight and not self._active_bg_inflight.done():
            self._active_bg_inflight.cancel()
            self._stats["background_tasks_deferred"] += 1
        return True

    def end_realtime_turn(self, turn_key: str) -> None:
        self._inflight_keys.discard(turn_key)
        self._active_realtime_turns = max(0, self._active_realtime_turns - 1)
        self._last_realtime_end = time.perf_counter()
        self._stats["realtime_turns_completed"] += 1

    def _ensure_bg_worker(self) -> None:
        if self._bg_worker_task is None or self._bg_worker_task.done():
            self._bg_worker_task = asyncio.create_task(self._background_loop())

    async def _background_loop(self) -> None:
        while True:
            item = await self._bg_queue.get()
            try:
                # Yield to active real-time turns or constrained RAM/CPU
                waited = 0.0
                while (
                    self._active_realtime_turns > 0
                    or (time.perf_counter() - self._last_realtime_end) < 0.15
                    or model_manager.is_resource_constrained()[0]
                ):
                    if waited == 0.0:
                        self._stats["background_tasks_deferred"] += 1
                    await asyncio.sleep(0.10)
                    waited += 0.10
                    if waited > 15.0:
                        break
                self._active_bg_inflight = asyncio.create_task(item.coro_factory())
                await asyncio.wait_for(self._active_bg_inflight, timeout=20.0)
                self._stats["background_tasks_completed"] += 1
            except asyncio.CancelledError:
                pass
            except Exception:
                pass
            finally:
                self._active_bg_inflight = None
                self._bg_queue.task_done()

    def submit_background(
        self,
        priority: TaskPriority,
        task_id: str,
        coro_factory: Callable[[], Awaitable[Any]],
    ) -> bool:
        """Queue a Priority 5/6 background task; drops gracefully if queue is full."""
        self._ensure_bg_worker()
        self._seq += 1
        try:
            self._bg_queue.put_nowait(
                _QueuedTask(priority=int(priority), seq=self._seq, task_id=task_id, coro_factory=coro_factory)
            )
            return True
        except asyncio.QueueFull:
            self._stats["background_tasks_deferred"] += 1
            return False

    async def prepare_interview_intro(
        self,
        interview_session: Any,
        voice: str | None = None,
        speed: float = 1.0,
    ) -> dict[str, Any]:
        """Pre-generate personalized opening question + Kokoro audio + warm up models before Start Interview."""
        t0 = time.perf_counter()
        llm_model = model_routing.get_model_name("interview")

        # Warm up STT, TTS, and primary LLM into memory/VRAM
        await model_manager.warmup_call_models(llm_model=llm_model)

        sys_prompt = interview_intelligence_service.build_prompt(interview_session, [], is_opening=True)
        messages = [
            {"role": "system", "content": sys_prompt},
            {"role": "user", "content": "I am ready to begin the interview."},
        ]

        intro_text = ""
        try:
            raw, _ = await asyncio.wait_for(
                ollama_client.chat(messages=messages, model=llm_model, temperature=0.55),
                timeout=8.0,
            )
            intro_text = raw.split("?")[0].strip()+"?" if "?" in raw else ""
        except Exception:
            intro_text = ""

        if not intro_text or re.search(r"\d+[- ](?:months?|years?)", intro_text,re.I):
            intro_text = interview_intelligence_service.deterministic_opening(interview_session)

        wav_bytes, tts_engine, tts_ms, dur, timings = await asyncio.to_thread(
            speech_synthesis_service.synthesize_with_timings, intro_text, speed, voice
        )
        audio_b64 = base64.b64encode(wav_bytes).decode("ascii") if wav_bytes else ""
        prep_ms = round((time.perf_counter() - t0) * 1000, 1)

        prepared = {
            "interview_id": interview_session.id,
            "text": intro_text,
            "audio_base64": audio_b64,
            "audio_duration": dur,
            "word_timings": timings,
            "tts_engine": tts_engine,
            "tts_ms": tts_ms,
            "prep_ms": prep_ms,
            "prepared_at": time.time(),
        }
        self._prepared_intros[(account_id.get(), interview_session.id)] = prepared
        return prepared

    def pop_prepared_intro(self, interview_id: int) -> dict[str, Any] | None:
        item = self._prepared_intros.pop((account_id.get(),interview_id), None)
        if item:
            self._stats["prepared_intros_used"] += 1
        return item

    def has_prepared_intro(self, interview_id: int) -> bool:
        return (account_id.get(),interview_id) in self._prepared_intros

    def status_snapshot(self) -> dict[str, Any]:
        return {
            "active_realtime_turns": self._active_realtime_turns,
            "background_queue_size": self._bg_queue.qsize(),
            "prepared_interviews_cached": [i for owner,i in self._prepared_intros if owner==account_id.get()],
            "stats": dict(self._stats),
            "model_manager": model_manager.status_snapshot(),
        }


ai_orchestrator = AIOrchestrator()
