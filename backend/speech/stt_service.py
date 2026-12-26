"""Local Speech-to-Text service powered by Faster-Whisper."""

from __future__ import annotations

import io
import time
import wave
from typing import Any

import numpy as np

from backend.core.config import settings


class STTService:
    """Lazy-loading Faster-Whisper wrapper with CPU/CUDA auto-selection."""

    def __init__(self) -> None:
        self._model = None
        self._loaded_name: str | None = None
        self._device_used: str = "cpu"
        self._load_error: str | None = None

    @property
    def status(self) -> dict[str, Any]:
        return {
            "loaded": self._model is not None,
            "model": self._loaded_name or settings.whisper_model,
            "device": self._device_used,
            "error": self._load_error,
        }

    def _ensure_model(self, model_name: str | None = None):
        target = model_name or settings.whisper_model
        if self._model is not None and self._loaded_name == target:
            return self._model

        try:
            from faster_whisper import WhisperModel
        except ImportError as exc:
            self._load_error = f"faster-whisper not installed: {exc}"
            raise RuntimeError(self._load_error) from exc

        device = settings.whisper_device
        compute_type = settings.whisper_compute_type

        if device == "auto":
            # Default to cpu int8 unless CUDA is explicitly verified working for CTranslate2
            device = "cpu"
            compute_type = "int8"

        if compute_type == "auto":
            compute_type = "float16" if device == "cuda" else "int8"

        try:
            self._model = WhisperModel(
                target,
                device=device,
                compute_type=compute_type,
                download_root=str(settings.models_dir / "whisper"),
            )
            self._loaded_name = target
            self._device_used = device
            self._load_error = None
            return self._model
        except Exception as exc:
            if device == "cuda":
                # Fallback to CPU int8
                self._model = WhisperModel(
                    target,
                    device="cpu",
                    compute_type="int8",
                    download_root=str(settings.models_dir / "whisper"),
                )
                self._loaded_name = target
                self._device_used = "cpu"
                self._load_error = None
                return self._model
            self._load_error = str(exc)
            raise

    def warmup(self, model_name: str | None = None) -> dict[str, Any]:
        """Pre-load Faster-Whisper into memory on call start."""
        self._ensure_model(model_name)
        return self.status

    def transcribe_pcm16(
        self,
        pcm_bytes: bytes,
        sample_rate: int = 16000,
        model_name: str | None = None,
    ) -> dict[str, Any]:
        """Transcribe raw 16-bit signed PCM mono audio and return transcript + word timestamps."""
        if not pcm_bytes:
            return {
                "text": "",
                "words": [],
                "duration_sec": 0.0,
                "avg_confidence": None,
                "latency_ms": 0.0,
            }

        audio_int16 = np.frombuffer(pcm_bytes, dtype=np.int16)
        duration_sec = len(audio_int16) / float(sample_rate)
        audio_float = audio_int16.astype(np.float32) / 32768.0

        return self._transcribe_array(audio_float, duration_sec, model_name)

    def transcribe_wav_bytes(
        self, wav_bytes: bytes, model_name: str | None = None
    ) -> dict[str, Any]:
        """Transcribe WAV-encoded audio bytes."""
        with wave.open(io.BytesIO(wav_bytes), "rb") as wf:
            channels = wf.getnchannels()
            sample_rate = wf.getframerate()
            frames = wf.readframes(wf.getnframes())

        audio_int16 = np.frombuffer(frames, dtype=np.int16)
        if channels > 1:
            audio_int16 = audio_int16.reshape(-1, channels).mean(axis=1).astype(np.int16)

        duration_sec = len(audio_int16) / float(sample_rate)
        audio_float = audio_int16.astype(np.float32) / 32768.0

        if sample_rate != 16000 and len(audio_float) > 0:
            from scipy.signal import resample_poly
            import math

            gcd = math.gcd(16000, sample_rate)
            audio_float = resample_poly(audio_float, 16000 // gcd, sample_rate // gcd).astype(
                np.float32
            )

        return self._transcribe_array(audio_float, duration_sec, model_name)

    def _transcribe_array(
        self,
        audio_float: np.ndarray,
        duration_sec: float,
        model_name: str | None = None,
    ) -> dict[str, Any]:
        start = time.perf_counter()
        model = self._ensure_model(model_name)

        lang_arg = "en" if (self._loaded_name or "").endswith(".en") else None
        segments, _info = model.transcribe(
            audio_float,
            language=lang_arg,
            beam_size=1,
            word_timestamps=True,
            vad_filter=False,
        )

        text_parts: list[str] = []
        words: list[dict[str, Any]] = []
        probs: list[float] = []
        no_speech_probs: list[float] = []

        for seg in segments:
            no_speech_probs.append(float(getattr(seg, "no_speech_prob", 0.0) or 0.0))
            if seg.text:
                text_parts.append(seg.text.strip())
            if getattr(seg, "words", None):
                for w in seg.words:
                    prob = float(getattr(w, "probability", 0.0) or 0.0)
                    probs.append(prob)
                    words.append(
                        {
                            "word": w.word.strip(),
                            "start": round(float(w.start), 3),
                            "end": round(float(w.end), 3),
                            "probability": round(prob, 3),
                        }
                    )

        latency_ms = round((time.perf_counter() - start) * 1000, 1)
        avg_conf = round(sum(probs) / len(probs), 3) if probs else None
        avg_no_speech = round(sum(no_speech_probs) / len(no_speech_probs), 3) if no_speech_probs else 0.0

        return {
            "text": " ".join(text_parts).strip(),
            "words": words,
            "duration_sec": round(duration_sec, 2),
            "avg_confidence": avg_conf,
            "no_speech_prob": avg_no_speech,
            "latency_ms": latency_ms,
        }


stt_service = STTService()
