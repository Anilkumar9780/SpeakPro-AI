# FlexSpeak AI — Voice Call Engineering & Final Test Report (Module 1)

## 1. Existing Architecture
- **Frontend**: Next.js 15 App Router (`http://127.0.0.1:3000/voice`) with `AudioWorkletProcessor` (25ms 16kHz PCM16 streaming), `AnalyserNode` real-time waveform, sequential `AudioPlaybackQueue` with `turn_id` filtering, and WebSocket (`/ws/voice`) with automatic reconnection.
- **Backend**: FastAPI (`http://127.0.0.1:8000`) with `AdaptiveSmartVAD` (300ms pre-buffer, noise floor, thinking-pause extension), `SemanticTurnDetector` (partial STT completeness check), `ConversationEngine` (structured `ConversationState`), and sentence-segmented streaming LLM -> parallel TTS worker queue.

## 2. AI Models Currently Being Used
- **Local LLM**: Ollama `qwen3.5:4b` (`num_ctx=4096`, `keep_alive=30m`, `think=false`, pinned in RTX 3050 VRAM at `~3,737 / 6,144 MiB`).
- **Speech-to-Text**: Faster-Whisper `base.en` (`int8` CPU, cached in `data/models/whisper/`).
- **Text-to-Speech**: Kokoro-82M ONNX (`kokoro-v1.0.onnx` + `voices-v1.0.bin`, cached in `data/models/kokoro/`).
- **VAD**: `AdaptiveSmartVAD` (`enable_inactivity_prompt=False`).

## 3. Problems Discovered & 4. Root Causes
1. **Browser Greeting Interrupted by Initial Mic Frames**:
   - *Root Cause*: During Playwright headless Edge testing (`--use-fake-device-for-media-stream`), initial audio frames arrived while `_send_greeting` was synthesizing Kokoro TTS, triggering `barge_in` before the greeting finished.
2. **Stale `small.en` Whisper Model in SQLite**:
   - *Root Cause*: `app_settings.whisper_model` in `data/flexspeak.db` was still set to `small.en` (3.7–5.7s STT latency) instead of the cached `base.en` (~1.0s).
3. **Mid-Call Configuration Changes Not Synced**:
   - *Root Cause*: `voice/page.tsx` only sent `config` on `ws.onopen`, so changing AI voice, speed, or coaching mode mid-call did not update the active WebSocket session.
4. **Object URL Leak & Missing App Icon 404**:
   - *Root Cause*: `testSpeaker` did not call `URL.revokeObjectURL`, and `/favicon.ico` returned 404 in browser console.

## 5. Fixes Implemented
- Added `greeting_in_progress` grace protection in [voice_ws.py](file:///c:/Users/anilk/development/FlexSpeak/backend/api/voice_ws.py) so initial mic frames do not cancel the opening greeting.
- Switched `app_settings.whisper_model` to `base.en` for ~4x faster STT.
- Added mid-call `config` sync `useEffect` and `URL.revokeObjectURL` cleanup in [voice/page.tsx](file:///c:/Users/anilk/development/FlexSpeak/frontend/src/app/voice/page.tsx).
- Added [icon.svg](file:///c:/Users/anilk/development/FlexSpeak/frontend/src/app/icon.svg) to eliminate browser 404 console errors.

## 6. Test Results
- **Playwright Browser E2E Test** (`pytest backend\tests\test_browser_voice.py -v -s`): **1 passed** (10.97s) — verified `http://127.0.0.1:3000/voice`, `Start Voice Call`, automatic greeting `"Hey! How was your day?"`, live turn, `End Call` cleanup, **0 page errors**, and **0 console errors**.
- **50-Turn Real Ollama Conversation Benchmark** (`test_50_turn_real_ollama_conversation_stability`): **PASSED** — 50 consecutive turns across software dev, interviews, cricket, business, client calls, and topic changes with zero banned generic phrases.
- **Unit, WebSocket & Real Audio Pipeline Suite** (`pytest backend\tests\test_conversation_engine.py backend\tests\test_voice_call.py backend\tests\test_backend.py -k "not 50_turn"`): **18 passed, 0 failed**.
- **Frontend Build**: `npm.cmd run typecheck` & `npm.cmd run build` — **Passed (0 errors, 17/17 routes)**.

## 7. Actual Latency & Resource Measurements
- **Voice WebSocket TTFA (`TTFA_median` / `TTFA_p95`)**: `1,709.7 ms` / `1,784.3 ms`
- **50-Turn Ollama LLM**: `TTFT_median = 698.5 ms` (`p95 = 856.4 ms`), `TOTAL_median = 1,619.3 ms` (`p95 = 2,758.9 ms`), `RSS_delta = +11.1 MB`
- **Warm Kokoro TTS (single phrase)**: `~1,117–1,146 ms`
- **Warm Faster-Whisper `base.en` STT**: `~1,014 ms`
- **GPU VRAM (`nvidia-smi`)**: `3,737 / 6,144 MiB` (RTX 3050 6GB)

## 8. Remaining Problems & Limitations
- **Physical Device & 30-Minute Wall-Clock Tests**: Automated tests used Playwright's fake media stream and prerecorded Kokoro WAV fixtures. Real physical microphone + laptop speaker acoustic echo cancellation and a full 30-minute continuous wall-clock voice call require live user testing.
- **Kokoro-ONNX CPU Execution**: Runs on CPU (`onnxruntime`); enabling `onnxruntime-gpu` would reduce TTS latency further.

## 9. Recommended Improvements
- Evaluate `onnxruntime-gpu` for Kokoro TTS to drop per-phrase synthesis under ~300ms.
- Add client-side VAD pre-filtering in `audio-processor.js` to save WebSocket bandwidth during extended silence.

## 10. Manual Testing Instructions
The live services are currently running:
1. Open **http://localhost:3000/voice** in Chrome or Edge.
2. Click **Test Mic** and **Test Speaker** in the right panel.
3. Click **Start Voice Call** — Alex will greet you automatically (*"Hey! How was your day?"*).
4. Speak naturally, test a 1.5s thinking pause mid-sentence, interrupt Alex mid-reply, and switch Conversation Styles (`Friendly`, `Professional`, `AI Interview`, `English Teacher`, `Random`).
