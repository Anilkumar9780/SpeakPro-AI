"""Configuration-based model routing for specialized FlexSpeak AI logical services."""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any

from backend.core.config import settings


@dataclass
class RouteTarget:
    task_type: str
    model_name: str
    provider: str  # ollama | faster_whisper | kokoro | silero_vad | local_dsp
    device_preference: str  # gpu | cpu | auto
    share_primary_llm: bool = True
    allow_during_call: bool = True


class ModelRoutingConfig:
    """Central configuration-driven routing table for all logical AI services."""

    def __init__(self) -> None:
        self._routes: dict[str, RouteTarget] = {
            "speech_detection": RouteTarget(
                task_type="speech_detection",
                model_name="silero-vad-onnx",
                provider="silero_vad",
                device_preference="cpu",
                share_primary_llm=False,
                allow_during_call=True,
            ),
            "noise_suppression": RouteTarget(
                task_type="noise_suppression",
                model_name="spectral-noise-gate-dsp",
                provider="local_dsp",
                device_preference="cpu",
                share_primary_llm=False,
                allow_during_call=True,
            ),
            "transcription": RouteTarget(
                task_type="transcription",
                model_name=settings.whisper_model,
                provider="faster_whisper",
                device_preference="cpu",
                share_primary_llm=False,
                allow_during_call=True,
            ),
            "conversation": RouteTarget(
                task_type="conversation",
                model_name="qwen3.5:4b",
                provider="ollama",
                device_preference="gpu",
                share_primary_llm=True,
                allow_during_call=True,
            ),
            "interview": RouteTarget(
                task_type="interview",
                model_name="qwen3.5:4b",
                provider="ollama",
                device_preference="gpu",
                share_primary_llm=True,
                allow_during_call=True,
            ),
            "grammar": RouteTarget(
                task_type="grammar",
                model_name="qwen3.5:4b",
                provider="ollama",
                device_preference="gpu",
                share_primary_llm=True,
                allow_during_call=True,
            ),
            "resume_analysis": RouteTarget(
                task_type="resume_analysis",
                model_name="qwen3.5:4b",
                provider="ollama",
                device_preference="gpu",
                share_primary_llm=True,
                allow_during_call=True,
            ),
            "evaluation": RouteTarget(
                task_type="evaluation",
                model_name="qwen3.5:4b",
                provider="ollama",
                device_preference="gpu",
                share_primary_llm=True,
                allow_during_call=True,
            ),
            "embeddings": RouteTarget(
                task_type="embeddings",
                model_name="qwen3-embedding:0.6b",
                provider="ollama",
                device_preference="cpu",  # Keep off GPU during calls to prevent evicting qwen3.5:4b
                share_primary_llm=False,
                allow_during_call=False,  # Deferred while live voice/interview call is active
            ),
            "speech_synthesis": RouteTarget(
                task_type="speech_synthesis",
                model_name="kokoro-v1.0",
                provider="kokoro",
                device_preference="cpu",
                share_primary_llm=False,
                allow_during_call=True,
            ),
        }

    def get(self, task_type: str) -> RouteTarget:
        if task_type not in self._routes:
            return self._routes["conversation"]
        return self._routes[task_type]

    def get_model_name(self, task_type: str, override: str | None = None) -> str:
        if override:
            return override
        return self.get(task_type).model_name

    def update_route(self, task_type: str, model_name: str, device_preference: str | None = None) -> dict[str, Any]:
        if task_type not in self._routes:
            raise ValueError(f"Unknown task_type: {task_type}")
        target = self._routes[task_type]
        target.model_name = model_name
        if device_preference in ("gpu", "cpu", "auto"):
            target.device_preference = device_preference
        return asdict(target)

    def snapshot(self) -> dict[str, dict[str, Any]]:
        return {k: asdict(v) for k, v in self._routes.items()}


model_routing = ModelRoutingConfig()
