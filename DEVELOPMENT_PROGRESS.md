# FlexSpeak AI - Development Progress

## Hardware Detection (Host Machine)
- **CPU**: AMD Ryzen 5 8645HS w/ Radeon 760M Graphics (6 cores, 12 threads)
- **GPU**: NVIDIA GeForce RTX 3050 6GB Laptop GPU (6144 MiB VRAM)
- **RAM**: 15.23 GB
- **Disk Free (C:)**: 362.51 GB
- **Ollama**: v0.40.25 installed

### Recommended Local Models (Auto-Selected for 6GB VRAM + 16GB RAM)
- **LLM (Ollama)**: `qwen2.5:3b` (primary low-latency voice coach, ~2.0 GB VRAM, strong English + Hindi), `qwen2.5:7b` (high-accuracy grammar/interview mode, ~4.7 GB VRAM), `qwen2.5:1.5b` (CPU/ultra-fast fallback)
- **STT (Faster-Whisper)**: `base.en` / `small` (`int8` on CPU or `float16` on CUDA)
- **VAD**: Silero VAD (ONNX/energy-hybrid fallback)
- **TTS**: Kokoro-82M (`kokoro-onnx`) with Piper / Windows SAPI fallback

---

## Phase Checklist
- [x] Workspace inspection & hardware detection
- [x] Phase 1: Project initialization, database setup, Ollama integration, basic AI conversation
- [x] Phase 2: Microphone integration, STT, TTS, continuous voice conversation, barge-in interruption
- [x] Phase 3: Grammar correction engine, Hindi explanations, correction modes, personalized AI teacher
- [x] Phase 4: Pronunciation trainer, fluency & hesitation analysis, vocabulary builder, mistake tracking
- [x] Phase 5: Dashboard, analytics, progress reports (PDF/CSV), 90-day learning roadmap, daily 30-min plan
- [x] Phase 6: Mock interviews, resume/JD parser, professional communication modes, local AI memory
- [x] Phase 7: Performance optimization, offline validation, automated tests, Windows scripts (`setup.bat`, `start.bat`, `stop.bat`), documentation
