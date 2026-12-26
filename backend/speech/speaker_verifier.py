"""Optional local speaker enrollment & verification (zero external dependencies, local JSON storage)."""

from __future__ import annotations

from datetime import datetime, timezone
import json
from pathlib import Path
from typing import Any

import numpy as np

from backend.core.config import settings


def _extract_voiceprint(pcm16_bytes: bytes, sample_rate: int = 16000) -> np.ndarray | None:
    """Compute a normalized 24-bin log-spectral voiceprint over voiced frames."""
    if not pcm16_bytes or len(pcm16_bytes) < sample_rate * 2 * 0.3:
        return None
    samples = np.frombuffer(pcm16_bytes, dtype=np.int16).astype(np.float32) / 32768.0
    frame_len = 512
    hop = 256
    if len(samples) < frame_len:
        return None

    win = np.hanning(frame_len).astype(np.float32)
    frames = []
    for start in range(0, len(samples) - frame_len + 1, hop):
        seg = samples[start : start + frame_len]
        rms = float(np.sqrt(np.mean(seg * seg)))
        if rms < 0.004:
            continue
        spec = np.abs(np.fft.rfft(seg * win))[:192]  # 0..6 kHz
        bands = np.array_split(spec, 24)
        band_energy = np.log1p([float(np.mean(b)) * 100.0 for b in bands])
        frames.append(band_energy)

    if len(frames) < 5:
        return None
    vec = np.mean(np.stack(frames, axis=0), axis=0)
    # Cepstral-like mean subtraction removes microphone/room tilt bias
    vec = vec - np.mean(vec)
    norm = float(np.linalg.norm(vec))
    if norm < 1e-6:
        return None
    return (vec / norm).astype(np.float32)


class LocalSpeakerVerifier:
    """Optional, consent-gated local speaker verification stored in data/speaker_profile.json."""

    def __init__(self, profile_path: Path | None = None) -> None:
        self._path = profile_path or (settings.data_dir / "speaker_profile.json")
        self._profile: dict[str, Any] | None = self._load()

    def _load(self) -> dict[str, Any] | None:
        if not self._path.exists():
            return None
        try:
            return json.loads(self._path.read_text(encoding="utf-8"))
        except Exception:
            return None

    def _save(self, data: dict[str, Any]) -> None:
        self._path.parent.mkdir(parents=True, exist_ok=True)
        self._path.write_text(json.dumps(data, indent=2), encoding="utf-8")
        self._profile = data

    def status(self) -> dict[str, Any]:
        if not self._profile:
            return {
                "enrolled": False,
                "enabled": False,
                "consent_given": False,
                "threshold": 0.72,
                "created_at": None,
            }
        return {
            "enrolled": bool(self._profile.get("embedding")),
            "enabled": bool(self._profile.get("enabled", False)),
            "consent_given": bool(self._profile.get("consent_given", False)),
            "threshold": float(self._profile.get("threshold", 0.72)),
            "created_at": self._profile.get("created_at"),
        }

    def is_active(self) -> bool:
        return bool(self._profile and self._profile.get("enabled") and self._profile.get("embedding"))

    def enroll(self, pcm16_bytes: bytes, consent: bool, sample_rate: int = 16000) -> dict[str, Any]:
        if not consent:
            raise ValueError("Explicit user consent is required to store a local speaker profile.")
        vec = _extract_voiceprint(pcm16_bytes, sample_rate)
        if vec is None:
            raise ValueError("Not enough clear speech detected for enrollment. Please speak for 2-5 seconds.")
        data = {
            "embedding": [round(float(x), 6) for x in vec.tolist()],
            "enabled": True,
            "consent_given": True,
            "threshold": 0.72,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        self._save(data)
        return self.status()

    def set_enabled(self, enabled: bool) -> dict[str, Any]:
        if not self._profile:
            raise ValueError("No local speaker profile enrolled yet.")
        self._profile["enabled"] = bool(enabled)
        self._save(self._profile)
        return self.status()

    def delete_profile(self) -> dict[str, Any]:
        self._profile = None
        if self._path.exists():
            self._path.unlink()
        return self.status()

    def verify(self, pcm16_bytes: bytes, sample_rate: int = 16000) -> tuple[bool, float]:
        """Return (is_enrolled_speaker, cosine_similarity). Always returns (True, 1.0) if disabled."""
        if not self.is_active():
            return True, 1.0
        vec = _extract_voiceprint(pcm16_bytes, sample_rate)
        if vec is None:
            return True, 1.0
        ref = np.asarray(self._profile["embedding"], dtype=np.float32)
        sim = float(np.dot(vec, ref))
        threshold = float(self._profile.get("threshold", 0.72))
        return sim >= threshold, round(sim, 3)


speaker_verifier = LocalSpeakerVerifier()
