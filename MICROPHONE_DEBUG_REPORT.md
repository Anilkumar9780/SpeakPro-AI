# FlexSpeak AI — Microphone Pipeline Debug Report

**Date:** 2026-12-24  
**Scope:** Module 1 — Real-Time AI Voice Call (`frontend/public/audio-processor.js`, `frontend/src/app/voice/page.tsx`, `backend/api/voice_ws.py`, `backend/speech/vad_service.py`, `backend/speech/stt_service.py`)

---

## 1. Exact Root Causes Identified

1. **Inactive AudioWorklet Graph & Suspended `AudioContext` (`frontend/src/app/voice/page.tsx`)**
   - `workletNode` was connected only on its input (`source.connect(workletNode)`) with **no output path** to `audioCtx.destination`. In Chromium/Edge, an `AudioWorkletNode` without an active pull path to `destination` can stop invoking `process()`, resulting in zero audio frames reaching the backend (`STT: 0 ms`, `LLM: 0 ms`, flat waveform).
   - `audioCtx.resume()` was not awaited when `AudioContext` initialized in `"suspended"` state.
   - **Fix:** Connected `workletNode -> silentGain (gain = 0) -> audioCtx.destination` so Chromium continuously pulls `AudioWorklet.process()` without causing microphone feedback, and added `if (audioCtx.state === "suspended") await audioCtx.resume();`.

2. **Over-Aggressive VAD Threshold & Double VAD Filtering (`backend/speech/vad_service.py`, `backend/speech/stt_service.py`)**
   - `AdaptiveSmartVAD` used `base_threshold=0.015` (and elevated thresholds during AI playback), which rejected quiet laptop microphones (typical speech `RMS 0.006–0.015`).
   - `STTService.transcribe_pcm16` passed `vad_filter=True` to `faster-whisper`, which could silently strip low-amplitude speech that had already passed `AdaptiveSmartVAD` or Push-to-Talk.
   - **Fix:** Calibrated `AdaptiveSmartVAD` to `base_threshold=0.006` and `noise_floor=0.0015` (capped at `0.005`, effective threshold capped at `max(base_threshold, min(0.012, noise_floor * 2.2))`), and set `vad_filter=False` in `STTService`.

3. **AudioWorklet Downsampling Phase Drift (`frontend/public/audio-processor.js`)**
   - Downsampling from 44.1 kHz / 48 kHz to 16 kHz across 128-sample Web Audio render quanta lacked fractional phase accumulation across blocks.
   - **Fix:** Implemented fractional phase (`_phase`) linear-interpolation downsampling to 16 kHz mono signed PCM16 little-endian (`320` samples = `640` bytes = `20 ms` frames), while computing pre-resampling `rawRms`, `peak`, `dbfs`, `workletFrames`, and `inputSampleRate`.

---

## 2. Files Modified

| File | Changes Made |
| --- | --- |
| `frontend/public/audio-processor.js` | Fractional phase linear-interpolation downsampling to 16 kHz mono PCM16 (`320` samples / `640` bytes); real-time `rawRms`, `peak`, `dbfs`, `workletFrames`, and `inputSampleRate` telemetry. |
| `frontend/src/app/voice/page.tsx` | Connected `workletNode -> silentGain(0) -> audioCtx.destination`; awaited `audioCtx.resume()`; added 24 real-time microphone diagnostic fields, silent/0-frame warning banner, `"mic inactive"` status guard, real 5s `Test Mic` (AudioWorklet + WAV playback + `POST /api/v1/speech/transcribe`), 5s `VAD Bypass -> Direct Whisper`, and `Push-to-Talk` (`Hold Space` / button). |
| `backend/api/voice_ws.py` | Added `backend_frames`, `stt_requests`, `last_transcript` counters; emits `vad_telemetry` every 10 frames or on `speech_started`; added `ptt_utterance` handler for Push-to-Talk PCM16 transcription and LLM response. |
| `backend/speech/vad_service.py` | Lowered `base_threshold` to `0.006` and capped noise floor adaptation so quiet laptop mics are detected; added `vad_prob`, `vad_threshold`, and `speech_duration_ms` to `process_chunk()` output. |
| `backend/speech/stt_service.py` | Changed `vad_filter=True` to `vad_filter=False` in `model.transcribe(...)`. |

---

## 3. Real-Time Microphone Diagnostics & Debugging Tools Added

The **Developer Diagnostics** panel on `/voice` now displays 24 live measurements:
- `Microphone Device`, `Microphone Permission`, `MediaStream Active`, `Audio Track Enabled`, `Audio Track Muted`, `Audio Track Ready State`
- `AudioContext State`, `Input Sample Rate`, `Output Sample Rate`
- `Raw RMS`, `Peak Amplitude`, `Input dBFS`
- `AudioWorklet Frames`, `PCM Frames Generated`, `WebSocket Frames Sent`, `Backend Frames Received`, `Backend Audio RMS`
- `VAD Probability`, `VAD Threshold`, `Speech Detected`, `Speech Duration`
- `STT Requests`, `Last Transcription`, `Last Audio Error`

Additional debugging tools added on `/voice`:
- **Test Mic (5s):** Captures 5 seconds of real AudioWorklet PCM16 audio, renders live level meter + waveform, allows in-memory WAV playback, and sends the recording to `POST /api/v1/speech/transcribe` to display the recognized transcript.
- **5s VAD Bypass -> Direct Whisper:** Records 5 seconds directly and sends it straight to Whisper, bypassing VAD segmentation.
- **Push-to-Talk Mode:** Hold `Space` or the **Hold to Talk** button to record and send `ptt_utterance` directly over WebSocket.

---

## 4. Verification & Test Status

### Automated & Simulated Tests (Passed)
Executed after final edits and production frontend rebuild (`npm.cmd run typecheck` and `npm.cmd run build` exited with code `0`):

Command:
```powershell
.\.venv\Scripts\python.exe -m pytest backend\tests\test_voice_call.py backend\tests\test_browser_voice.py -v -s
```
Result: **7 passed in 61.87s**
- `test_vad_prebuffer_thinking_pause_noise_and_prolonged_silence` — **PASSED** (unit/VAD)
- `test_tts_markdown_sanitization_and_kokoro_synthesis` — **PASSED** (Kokoro TTS)
- `test_prompt_rules_and_three_coaching_modes` — **PASSED** (prompt/coaching modes)
- `test_websocket_call_lifecycle_greeting_barge_in_modes_and_recalls` — **PASSED** (simulated WebSocket turns; `turns=4 TTFA_median=6592.6ms TTFA_p95=6769.1ms LLM_TTFT_median=902.3ms LLM_total_median=6591.9ms TTS_median=4338.4ms`)
- `test_stt_prerecorded_silence_and_tone` — **PASSED** (audio fixture STT)
- `test_real_speech_audio_pipeline_end_to_end` — **PASSED** (real speech audio fixture through WebSocket + VAD + Faster Whisper + Qwen + Kokoro; `transcript='Today I was working on my React project.'`, `stt_ms: 646.0`, `llm_ttft_ms: 592.9`, `ttfa_ms: 6005.3`)
- `test_browser_voice_call_ui_and_live_websocket` — **PASSED** (Playwright headless browser test against `http://127.0.0.1:3000/voice`)

### Physical Microphone Tests (Pending User Verification)
Because automated tests run with audio fixtures / headless browser mocks rather than your physical Windows microphone hardware, the following physical tests remain **pending your interactive verification**:
1. 5-second **Test Mic** recording, playback, and transcription.
2. Live **Developer Diagnostics** readings (`AudioWorklet Frames`, `Raw RMS`, `Backend Frames Received`, `VAD Probability`, `Last Transcription`).
3. **Push-to-Talk** (`Hold Space`) single-turn test.
4. **Hands-free multi-turn conversation** (5+ consecutive spoken turns + barge-in).

---

## 5. Manual Testing Instructions

All services are running locally:
- **Frontend:** `http://localhost:3000/voice`
- **Backend:** `http://127.0.0.1:8000`
- **Ollama:** `http://127.0.0.1:11434`

1. Open `http://localhost:3000/voice` in your browser and allow microphone permission if prompted.
2. Expand **Developer Diagnostics**.
3. Click **Test Mic (5s)** and speak a sentence (e.g., *"Hello, I am testing my microphone on FlexSpeak AI"*). Verify:
   - The level meter moves, playback sounds clear, and the recognized transcript appears.
4. Click **Start Voice Call** and wait for Alex's greeting to finish.
5. Speak naturally into your microphone and check **Developer Diagnostics**:
   - Confirm `AudioContext State` is `running`, `AudioWorklet Frames` and `WebSocket Frames Sent` are increasing, and `Backend Frames Received` matches.
   - Confirm `Raw RMS` rises when you speak and `VAD Probability` crosses `VAD Threshold`.
   - Confirm your transcript appears in the conversation and Alex responds.
6. If hands-free VAD still misses quiet speech, test **5s VAD Bypass** or toggle **Push-to-Talk** (`Hold Space`) and share the diagnostic values from **Developer Diagnostics** so we can tune further if needed.
