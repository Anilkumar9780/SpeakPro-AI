"""Provider interfaces for swappable STT, TTS, VAD, and LLM engines."""

from __future__ import annotations

from abc import ABC, abstractmethod
from collections.abc import AsyncGenerator
from typing import Any


class VADProvider(ABC):
    @abstractmethod
    def process_chunk(self, pcm16_bytes: bytes, ai_speaking: bool = False) -> dict[str, Any]:
        """Process a 20-30ms PCM16 audio frame and return speech/utterance state."""

    @abstractmethod
    def reset_all(self) -> None:
        """Reset all internal buffers and state."""


class STTProvider(ABC):
    @abstractmethod
    def warmup(self, model_name: str | None = None) -> dict[str, Any]:
        """Pre-load speech recognition model into memory."""

    @abstractmethod
    def transcribe_pcm16(
        self,
        pcm_bytes: bytes,
        sample_rate: int = 16000,
        model_name: str | None = None,
    ) -> dict[str, Any]:
        """Transcribe 16-bit signed PCM mono audio."""


class TTSProvider(ABC):
    @abstractmethod
    def warmup(self) -> dict[str, Any]:
        """Pre-load text-to-speech model into memory."""

    @abstractmethod
    def synthesize_wav(
        self,
        text: str,
        speed: float = 1.0,
        voice: str | None = None,
    ) -> tuple[bytes, str, float]:
        """Synthesize text to WAV bytes and return (wav_bytes, engine_name, latency_ms)."""


class LLMProvider(ABC):
    @abstractmethod
    def stream_chat(
        self,
        messages: list[dict[str, str]],
        model: str | None = None,
        temperature: float = 0.7,
        max_tokens: int | None = None,
    ) -> AsyncGenerator[str, None]:
        """Stream response tokens asynchronously."""
