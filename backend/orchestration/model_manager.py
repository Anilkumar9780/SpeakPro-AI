"""Hardware-aware centralized ModelManager for FlexSpeak AI."""

from __future__ import annotations

import asyncio
from dataclasses import asdict, dataclass, field
import time
from typing import Any

import psutil

from backend.ai.ollama_client import ollama_client
from backend.orchestration.model_routing import model_routing
from backend.services.hardware import HardwareSpecs, detect_hardware
from backend.speech.stt_service import stt_service
from backend.speech.tts_service import tts_service


@dataclass
class ManagedModelState:
    name: str
    provider: str
    device: str
    loaded: bool = False
    healthy: bool = True
    estimated_vram_mb: int = 0
    estimated_ram_mb: int = 0
    last_used_at: float = 0.0
    warmup_ms: float = 0.0
    active_requests: int = 0
    eviction_count: int = 0
    last_error: str | None = None


class ModelManager:
    """Centralized lifecycle, VRAM guard, warm-up, and health manager for local AI models."""

    def __init__(self) -> None:
        self._specs: HardwareSpecs | None = None
        self._models: dict[str, ManagedModelState] = {}
        self._active_call_sessions: set[str] = set()
        self._primary_gpu_llm: str | None = None
        self._lock = asyncio.Lock()

    def hardware_specs(self) -> HardwareSpecs:
        if self._specs is None:
            self._specs = detect_hardware()
        return self._specs

    def register_call_session(self, session_key: str) -> None:
        self._active_call_sessions.add(session_key)

    def unregister_call_session(self, session_key: str) -> None:
        self._active_call_sessions.discard(session_key)

    def has_active_call(self) -> bool:
        return len(self._active_call_sessions) > 0

    def is_resource_constrained(self) -> tuple[bool, str]:
        mem = psutil.virtual_memory()
        cpu = psutil.cpu_percent(interval=None)
        if mem.percent >= 97.5:
            return True, f"high_ram:{mem.percent:.1f}%"
        if cpu >= 92.0:
            return True, f"high_cpu:{cpu:.1f}%"
        return False, "ok"

    def can_run_gpu_model(self, model_name: str) -> bool:
        """Prevent loading a second heavy GPU model while a primary call LLM is active on 6GB VRAM."""
        if not self.has_active_call():
            return True
        if self._primary_gpu_llm is None or self._primary_gpu_llm == model_name:
            return True
        # Secondary models (e.g. embeddings) must not evict the active call LLM
        return False

    async def warmup_call_models(self, llm_model: str | None = None, whisper_model: str | None = None) -> dict[str, Any]:
        """Warm up latency-critical call models once and keep them resident."""
        async with self._lock:
            target_llm = await ollama_client.resolve_chat_model(
                llm_model or model_routing.get_model_name("conversation")
            )
            target_stt = whisper_model or model_routing.get_model_name("transcription")
            t0 = time.perf_counter()

            # Warm CPU STT & TTS in parallel with GPU LLM warm-up
            tts_task = asyncio.to_thread(tts_service.warmup)
            stt_task = asyncio.to_thread(stt_service.warmup, target_stt)
            llm_task = ollama_client.warmup_chat(target_llm)
            tts_res, stt_res, llm_ok = await asyncio.gather(tts_task, stt_task, llm_task, return_exceptions=True)

            total_ms = round((time.perf_counter() - t0) * 1000, 1)
            now = time.time()

            self._primary_gpu_llm = target_llm
            self._models[target_llm] = ManagedModelState(
                name=target_llm,
                provider="ollama",
                device="gpu" if self.hardware_specs().gpu.available else "cpu",
                loaded=bool(llm_ok is True),
                healthy=bool(llm_ok is True),
                estimated_vram_mb=3737 if self.hardware_specs().gpu.available else 0,
                last_used_at=now,
                warmup_ms=total_ms,
            )
            self._models[f"whisper:{target_stt}"] = ManagedModelState(
                name=target_stt,
                provider="faster_whisper",
                device="cpu",
                loaded=isinstance(stt_res, dict) and bool(stt_res.get("loaded")),
                healthy=not isinstance(stt_res, Exception),
                estimated_ram_mb=320,
                last_used_at=now,
                warmup_ms=total_ms,
            )
            self._models["kokoro-v1.0"] = ManagedModelState(
                name="kokoro-v1.0",
                provider="kokoro",
                device="cpu",
                loaded=isinstance(tts_res, dict) and bool(tts_res.get("loaded")),
                healthy=not isinstance(tts_res, Exception),
                estimated_ram_mb=450,
                last_used_at=now,
                warmup_ms=total_ms,
            )

            return {
                "warmup_ms": total_ms,
                "llm_model": target_llm,
                "llm_ready": llm_ok is True,
                "stt_ready": isinstance(stt_res, dict) and bool(stt_res.get("loaded")),
                "tts_ready": isinstance(tts_res, dict) and bool(tts_res.get("loaded")),
            }

    def mark_inference_start(self, model_name: str) -> None:
        st = self._models.get(model_name)
        if st:
            st.active_requests += 1
            st.last_used_at = time.time()

    def mark_inference_end(self, model_name: str, error: str | None = None) -> None:
        st = self._models.get(model_name)
        if st:
            st.active_requests = max(0, st.active_requests - 1)
            st.last_used_at = time.time()
            if error:
                st.last_error = error

    async def unload_model(self, model_name: str) -> bool:
        """Explicitly unload an Ollama model from VRAM/RAM when idle."""
        try:
            client = ollama_client._get_client()
            resp = await client.post(
                f"{ollama_client.base_url}/api/chat",
                json={"model": model_name, "messages": [], "keep_alive": 0},
            )
            if model_name in self._models:
                self._models[model_name].loaded = False
                self._models[model_name].eviction_count += 1
            if self._primary_gpu_llm == model_name:
                self._primary_gpu_llm = None
            return resp.status_code == 200
        except Exception:
            return False

    def status_snapshot(self) -> dict[str, Any]:
        specs = self.hardware_specs()
        mem = psutil.virtual_memory()
        return {
            "hardware": {
                "cpu": specs.cpu_name,
                "cpu_cores": specs.cpu_cores,
                "cpu_threads": specs.cpu_threads,
                "ram_total_gb": round(specs.ram_total_gb, 2),
                "ram_used_percent": mem.percent,
                "gpu": asdict(specs.gpu),
            },
            "active_call_sessions": len(self._active_call_sessions),
            "primary_gpu_llm": self._primary_gpu_llm,
            "models": {k: asdict(v) for k, v in self._models.items()},
            "routing": model_routing.snapshot(),
        }


model_manager = ModelManager()
