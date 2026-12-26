# FlexSpeak AI - Architecture Documentation

## System Overview
FlexSpeak AI runs 100% locally on Windows 10/11, binding all services to `127.0.0.1` with zero external telemetry or paid APIs.

```
[Next.js 15 App Router (localhost:3000)]
   ├── Web Audio API (16kHz PCM16 capture + AnalyserNode waveform)
   ├── WebSocket (/ws/voice) ──► [FastAPI Backend (127.0.0.1:8000)]
   └── REST API (/api/*)           ├── EnergyVAD / Silero VAD
                                   ├── Faster-Whisper STT (int8/CUDA)
                                   ├── Ollama Local LLM (qwen2.5:3b)
                                   ├── Kokoro-ONNX / Windows SAPI5 TTS
                                   ├── Grammar & Fluency Analytics
                                   └── SQLite WAL (./data/flexspeak.db)
```

## Key Design Decisions
1. **Real-Time Barge-In & Echo Prevention**: The frontend monitors microphone amplitude during AI playback and sends `barge_in` over WebSocket to cancel active LLM/TTS tasks immediately, while gating low-amplitude echo when AI audio is playing.
2. **Honest Metrics**: Fluency WPM, pause counts, and Whisper word-recognition probabilities are computed from actual audio/transcript timestamps. Pronunciation feedback never penalizes an Indian accent and distinguishes ASR uncertainty from speech errors.
3. **Privacy-First**: Audio recording persistence is disabled by default (`SAVE_AUDIO_RECORDINGS=false`). All memory, mistakes, and reports live in `./data/flexspeak.db` with one-click JSON export and full deletion controls.
