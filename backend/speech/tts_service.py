"""Local Text-to-Speech service using Kokoro-ONNX with Windows SAPI5 fallback."""

from __future__ import annotations

import io
import logging
import threading
import os
import re
import subprocess
import tempfile
import time
import wave
from pathlib import Path
from typing import Any

import numpy as np

from backend.core.config import settings


_TECH_PRONUNCIATION: list[tuple[str, str]] = [
    (r"\bNext\.js\b", "Next J S"),
    (r"\bNode\.js\b", "Node J S"),
    (r"\bReact\.js\b", "React J S"),
    (r"\bCI/CD\b", "C I C D"),
    (r"\bAPIs\b", "A P I s"),
    (r"\bAPI\b", "A P I"),
    (r"\bTTS\b", "T T S"),
    (r"\bSTT\b", "S T T"),
    (r"\bLLM\b", "L L M"),
    (r"\bUI\b", "U I"),
    (r"\bUX\b", "U X"),
]


def sanitize_text_for_tts(text: str) -> str:
    """Strip Markdown/formatting and normalize technical abbreviations for natural TTS."""
    clean = re.sub(r"```[\s\S]*?```", " ", text)
    clean = re.sub(r"[*_`#~>|]+", "", clean)
    clean = re.sub(r"\[([^\]]+)\]\([^\)]+\)", r"\1", clean)
    for pattern, repl in _TECH_PRONUNCIATION:
        clean = re.sub(pattern, repl, clean)
    clean = re.sub(r"\s+", " ", clean).strip()
    return clean


def _normalize_and_fade(samples: np.ndarray, sample_rate: int) -> np.ndarray:
    """Peak-normalize to -1.5 dBFS and apply 5ms edge fades to prevent clicks between phrases."""
    if len(samples) == 0:
        return samples
    peak = float(np.max(np.abs(samples)))
    if peak > 0.02:
        samples = samples * (0.84 / peak)
    fade_len = min(int(sample_rate * 0.005), len(samples) // 4)
    if fade_len > 1:
        ramp = np.linspace(0.0, 1.0, fade_len, dtype=np.float32)
        samples[:fade_len] *= ramp
        samples[-fade_len:] *= ramp[::-1]
    return samples


class TTSService:
    """Synthesizes natural English speech locally with Kokoro-ONNX or Windows SAPI5."""

    def __init__(self) -> None:
        self._load_lock = threading.Lock()
        self._kokoro = None
        self._kokoro_error: str | None = None

    def _kokoro_paths(self) -> tuple[Path, Path]:
        kokoro_dir = settings.models_dir / "kokoro"
        return kokoro_dir / "kokoro-v1.0.onnx", kokoro_dir / "voices-v1.0.bin"

    def _ensure_kokoro(self):
        with self._load_lock:
            return self._load_kokoro()

    def _load_kokoro(self):
        if self._kokoro is not None:
            return self._kokoro
        model_path, voices_path = self._kokoro_paths()
        if not model_path.exists() or not voices_path.exists():
            return None
        try:
            import onnxruntime as ort
            from kokoro_onnx import Kokoro

            avail = ort.get_available_providers()
            providers = ["CUDAExecutionProvider", "CPUExecutionProvider"] if "CUDAExecutionProvider" in avail else ["CPUExecutionProvider"]
            opts = ort.SessionOptions()
            opts.intra_op_num_threads = 8
            opts.inter_op_num_threads = 1
            opts.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
            opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
            sess = ort.InferenceSession(str(model_path), sess_options=opts, providers=providers)
            self._kokoro = Kokoro.from_session(sess, str(voices_path)) if hasattr(Kokoro, "from_session") else Kokoro(str(model_path), str(voices_path))
            self._kokoro_error = None
            return self._kokoro
        except Exception as exc:
            logging.exception("Kokoro initialization failed")
            self._kokoro_error = str(exc)
            return None

    @property
    def status(self) -> dict[str, Any]:
        model_path, voices_path = self._kokoro_paths()
        kokoro_ready = model_path.exists() and voices_path.exists()
        return {
            "kokoro_models_present": kokoro_ready,
            "kokoro_loaded": self._kokoro is not None,
            "active_engine": "kokoro" if kokoro_ready else "windows-sapi",
            "error": self._kokoro_error,
        }

    def warmup(self) -> dict[str, Any]:
        """Load the session once without competing with real speech for CPU."""
        self._ensure_kokoro()
        return {"loaded": self._kokoro is not None, **self.status}

    def synthesize_wav(
        self,
        text: str,
        speed: float = 1.0,
        voice: str | None = None,
    ) -> tuple[bytes, str, float]:
        """Return (wav_bytes, engine_used, latency_ms)."""
        clean = sanitize_text_for_tts(text)
        if not clean:
            return b"", "none", 0.0

        speed = max(0.65, min(1.5, float(speed)))
        start = time.perf_counter()

        kokoro = self._ensure_kokoro()
        if kokoro is not None:
            try:
                samples, sample_rate = kokoro.create(
                    clean,
                    voice=voice or settings.tts_voice,
                    speed=speed,
                    lang="en-us",
                )
                samples = _normalize_and_fade(np.asarray(samples, dtype=np.float32), sample_rate)
                pcm = (np.clip(samples, -1.0, 1.0) * 32767).astype(np.int16)
                buf = io.BytesIO()
                with wave.open(buf, "wb") as wf:
                    wf.setnchannels(1)
                    wf.setsampwidth(2)
                    wf.setframerate(sample_rate)
                    wf.writeframes(pcm.tobytes())
                latency_ms = round((time.perf_counter() - start) * 1000, 1)
                return buf.getvalue(), "kokoro", latency_ms
            except Exception as exc:
                logging.exception("Kokoro synthesis failed")
                self._kokoro_error = str(exc)

        # Fallback: Windows built-in System.Speech SAPI5 synthesizer (100% offline)
        wav_bytes = self._synthesize_windows_sapi(clean, speed)
        if len(wav_bytes) <= 44:
            raise RuntimeError(f"Kokoro: {self._kokoro_error or 'missing model files'}. SAPI returned empty audio")
        latency_ms = round((time.perf_counter() - start) * 1000, 1)
        return wav_bytes, "windows-sapi", latency_ms

    def _synthesize_windows_sapi(self, text: str, speed: float) -> bytes:
        # Map speed 0.65..1.5 to SAPI rate -4..+4
        sapi_rate = max(-5, min(5, int(round((speed - 1.0) * 8))))
        safe_text = text.replace("'", "''").replace('"', " ")

        tmp_dir = settings.data_dir / "tmp"
        tmp_dir.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(suffix=".wav", dir=str(tmp_dir), delete=False) as tmp:
            tmp_path = tmp.name

        try:
            ps_script = (
                "Add-Type -AssemblyName System.Speech; "
                "$s = New-Object System.Speech.Synthesis.SpeechSynthesizer; "
                f"$s.Rate = {sapi_rate}; "
                "$s.Volume = 100; "
                f"$s.SetOutputToWaveFile('{tmp_path}'); "
                f"$s.Speak('{safe_text}'); "
                "$s.Dispose();"
            )
            subprocess.run(
                ["powershell", "-NoProfile", "-Command", ps_script],
                capture_output=True,
                timeout=20,
                check=False,
            )
            if os.path.exists(tmp_path):
                with open(tmp_path, "rb") as f:
                    return f.read()
        finally:
            if os.path.exists(tmp_path):
                try:
                    os.remove(tmp_path)
                except OSError:
                    pass
        return b""


tts_service = TTSService()
