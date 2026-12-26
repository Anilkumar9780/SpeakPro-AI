# FlexSpeak AI

**FlexSpeak AI** is a private, 100% local AI-powered English Communication Coach, speaking partner, and interview trainer built for Hindi-speaking software developers on Windows 10/11.

## Features
- **Real-Time AI Voice Call**: Hands-free WebSocket voice calls with live waveform, animated orb, barge-in interruption, mic/speaker selection, silence detection, speaking speed control, and real STT/LLM/TTS latency metrics.
- **Personal AI English Teacher**: Instant, Conversation, and Strict Teacher modes with polite corrections and Hindi explanations.
- **Grammar Correction Engine**: Accessible word-level diffs (color + strikethrough/underline), professional rewrites, and Hindi explanations.
- **Pronunciation Trainer**: Targeted drills for Hindi speakers (`V vs W`, `TH`, `S vs SH`, short/long vowels, ending consonants, word stress) using real Whisper audio analysis.
- **Practice Modes & Interview Prep**: Daily, Office, Software Developer, Confidence Challenges, Free Talk, and local PDF/text Resume + JD interview question generator.
- **Vocabulary & 90-Day Roadmap**: SM-2 spaced repetition flashcards, custom words, 30-minute daily plan, and 90-day roadmap.
- **Dashboard & Reports**: Real SQLite analytics with daily/weekly/monthly filters and CSV/PDF export.

## Detected Hardware & Recommended Models
- **CPU**: AMD Ryzen 5 8645HS (6 cores, 12 threads)
- **GPU**: NVIDIA GeForce RTX 3050 6GB Laptop GPU
- **RAM**: 15.23 GB
- **Recommended Models**: `qwen2.5:3b` (Ollama LLM), `base.en` (Faster-Whisper `int8`), `kokoro-onnx` / Windows SAPI5 TTS.

## Quick Start (Windows)
1. Run `setup.bat` to create `.venv`, install dependencies, initialize SQLite, and pull `qwen2.5:3b` via Ollama.
2. Run `start.bat` to start Ollama, FastAPI (`127.0.0.1:8000`), and Next.js (`http://localhost:3000`).
3. Run `stop.bat` to safely stop all FlexSpeak AI processes.

## Model Download Instructions
```bat
ollama pull qwen2.5:3b
REM Optional higher-accuracy model (fits in 6GB VRAM):
ollama pull qwen2.5:7b
```
Faster-Whisper (`base.en`) downloads automatically on first transcription into `./data/models/whisper`.

## Troubleshooting (Windows)
- **Ollama Offline**: Ensure Ollama is running (`ollama serve`) and `qwen2.5:3b` is pulled (`ollama list`).
- **Microphone Not Working**: Allow microphone access in Windows Privacy Settings and your browser for `http://localhost:3000`.
- **Port Already in Use**: Run `stop.bat` before `start.bat`.

## Future Improvements
- Optional phoneme-level forced alignment (e.g. WhisperX / Montreal Forced Aligner) for granular syllable scoring.
- Pre-bundled Tauri `.msi` installer with embedded Ollama/Whisper sidecar.

## Account authentication

See [Authentication setup](AUTHENTICATION_SETUP.md) for migration, Google Cloud Console, SMTP, and deployment instructions.
