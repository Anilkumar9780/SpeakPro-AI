"""Hardware detection and local AI model recommendation service."""

from __future__ import annotations

import os
import platform
import shutil
import subprocess
from dataclasses import asdict, dataclass
from typing import Any

import psutil


@dataclass
class GPUInfo:
    available: bool
    name: str | None = None
    vram_total_mb: int = 0
    vram_free_mb: int = 0
    cuda_available: bool = False


@dataclass
class HardwareSpecs:
    os: str
    os_version: str
    cpu_name: str
    cpu_cores: int
    cpu_threads: int
    ram_total_gb: float
    ram_available_gb: float
    disk_free_gb: float
    gpu: GPUInfo


def _detect_gpu() -> GPUInfo:
    """Detect NVIDIA GPU via nvidia-smi without requiring PyTorch."""
    nvidia_smi = shutil.which("nvidia-smi")
    if not nvidia_smi:
        return GPUInfo(available=False)

    try:
        result = subprocess.run(
            [
                nvidia_smi,
                "--query-gpu=name,memory.total,memory.free",
                "--format=csv,noheader,nounits",
            ],
            capture_output=True,
            text=True,
            timeout=5,
            check=False,
        )
        if result.returncode == 0 and result.stdout.strip():
            first_line = result.stdout.strip().splitlines()[0]
            parts = [p.strip() for p in first_line.split(",")]
            if len(parts) >= 3:
                return GPUInfo(
                    available=True,
                    name=parts[0],
                    vram_total_mb=int(float(parts[1])),
                    vram_free_mb=int(float(parts[2])),
                    cuda_available=True,
                )
    except Exception:
        pass

    return GPUInfo(available=False)


def detect_hardware(data_path: str = ".") -> HardwareSpecs:
    """Collect CPU, RAM, Disk, and GPU specifications."""
    mem = psutil.virtual_memory()
    disk = shutil.disk_usage(os.path.abspath(data_path))
    cpu_name = platform.processor() or os.environ.get("PROCESSOR_IDENTIFIER", "Unknown CPU")

    return HardwareSpecs(
        os=platform.system(),
        os_version=platform.version(),
        cpu_name=cpu_name,
        cpu_cores=psutil.cpu_count(logical=False) or 1,
        cpu_threads=psutil.cpu_count(logical=True) or 1,
        ram_total_gb=round(mem.total / (1024**3), 2),
        ram_available_gb=round(mem.available / (1024**3), 2),
        disk_free_gb=round(disk.free / (1024**3), 2),
        gpu=_detect_gpu(),
    )


def recommend_models(specs: HardwareSpecs) -> dict[str, Any]:
    """Recommend compatible local LLM, STT, VAD, and TTS models for the detected hardware."""
    vram_gb = specs.gpu.vram_total_mb / 1024 if specs.gpu.available else 0.0
    ram_gb = specs.ram_total_gb

    if specs.gpu.available and vram_gb >= 7.5:
        tier = "high_gpu"
        llm_primary = "qwen2.5:7b"
        llm_alternatives = ["qwen2.5:3b", "llama3.1:8b"]
        whisper_model = "small.en"
        whisper_device = "cuda"
        whisper_compute = "float16"
    elif specs.gpu.available and vram_gb >= 5.0:
        tier = "mid_gpu"
        llm_primary = "qwen2.5:3b"
        llm_alternatives = ["qwen2.5:7b", "qwen2.5:1.5b"]
        whisper_model = "base.en"
        whisper_device = "auto"
        whisper_compute = "int8"
    elif specs.gpu.available and vram_gb >= 3.5:
        tier = "entry_gpu"
        llm_primary = "qwen2.5:3b"
        llm_alternatives = ["qwen2.5:1.5b"]
        whisper_model = "base.en"
        whisper_device = "cpu"
        whisper_compute = "int8"
    elif ram_gb >= 12.0:
        tier = "cpu_standard"
        llm_primary = "qwen2.5:3b"
        llm_alternatives = ["qwen2.5:1.5b"]
        whisper_model = "base.en"
        whisper_device = "cpu"
        whisper_compute = "int8"
    else:
        tier = "cpu_lightweight"
        llm_primary = "qwen2.5:1.5b"
        llm_alternatives = ["qwen2.5:0.5b"]
        whisper_model = "tiny.en"
        whisper_device = "cpu"
        whisper_compute = "int8"

    return {
        "hardware": asdict(specs),
        "tier": tier,
        "recommendations": {
            "llm_primary": llm_primary,
            "llm_alternatives": llm_alternatives,
            "whisper_model": whisper_model,
            "whisper_device": whisper_device,
            "whisper_compute_type": whisper_compute,
            "vad_model": "silero-vad",
            "tts_primary": "kokoro-onnx",
            "tts_fallback": "windows-sapi",
        },
        "notes": (
            f"Detected {specs.gpu.name} ({vram_gb:.1f} GB VRAM) and {ram_gb:.1f} GB RAM. "
            f"Recommended {llm_primary} for low-latency voice coaching with headroom for STT/TTS."
            if specs.gpu.available
            else f"No dedicated NVIDIA GPU detected ({ram_gb:.1f} GB RAM). Configured for CPU-optimized int8 execution."
        ),
    }
