# FlexSpeak AI (Code Logic Flex) — Project Status

## Current Phase: Module 1 — Real-Time AI Voice Conversation
- **Status**: Ready for User Live Verification
- **Scope**: Exclusive focus on real-time AI voice conversation (`Alex` companion persona, AudioWorklet 25ms streaming, AdaptiveSmartVAD with thinking-pause tolerance & silent waiting, sentence-segmented Ollama + Kokoro TTS streaming, barge-in cancellation, and Voice Call UI).

## Hardware Profile (Windows Host)
- **CPU**: AMD Ryzen 5 8645HS w/ Radeon 760M Graphics (6 cores, 12 threads)
- **GPU**: NVIDIA GeForce RTX 3050 6GB Laptop GPU (6144 MiB VRAM)
- **RAM**: 15.23 GB
- **Disk Free**: ~357 GB
- **Local AI Stack**: Ollama (`qwen3.5:4b` / `qwen3.5:2b` / `qwen3-embedding:0.6b`), Faster-Whisper (`base.en` cached locally), Kokoro-82M ONNX (`kokoro-v1.0.onnx` + `voices-v1.0.bin` cached locally), AdaptiveSmartVAD.
