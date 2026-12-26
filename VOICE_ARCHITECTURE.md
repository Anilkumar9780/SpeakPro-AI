# FlexSpeak AI — Real-Time Voice Architecture (Module 1)

## End-to-End Streaming Pipeline
```
Browser Microphone (48kHz, Echo Cancellation + Noise Suppression + AGC)
  └─► AudioWorklet (frontend/public/audio-processor.js)
        Downsamples to 16kHz PCM16 in 25ms frames + RMS meter
  └─► WebSocket (/ws/voice)
        └─► AdaptiveSmartVAD (backend/speech/vad_service.py)
              300ms pre-buffer, noise-floor tracking, 900ms normal / 2000ms thinking pause,
              automatic inactivity prompts DISABLED by default
        └─► Faster-Whisper STT (backend/speech/stt_service.py)
        └─► Conversation Manager (backend/api/voice_ws.py)
              Alex System Prompt + Rolling History + Long-Call Summary + turn_id Cancellation
        └─► Ollama Streaming LLM (backend/ai/ollama_client.py)
              Sentence/Phrase Segmenter
        └─► Kokoro-ONNX TTS Worker Queue (backend/speech/tts_service.py)
  └─► Sequential AudioPlaybackQueue (frontend/src/app/voice/page.tsx)
        turn_id-guarded playback + instant flush on barge_in_ack
```

## Provider Interfaces
Abstract interfaces in [providers.py](file:///c:/Users/anilk/development/FlexSpeak/backend/speech/providers.py) (`VADProvider`, `STTProvider`, `TTSProvider`, `LLMProvider`) allow swapping speech, language, and voice models without rewriting the call orchestrator.
