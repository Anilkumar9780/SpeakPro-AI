# FlexSpeak AI — Audio Pipeline Fix Report

**Date:** 2026-12-24  
**Scope:** Module 1 — Real-Time AI Voice Call (`frontend/src/lib/audioSessionManager.ts`, `frontend/src/app/voice/page.tsx`, `frontend/public/audio-processor.js`, `backend/speech/vad_service.py`, `backend/speech/stt_service.py`, `backend/speech/speaker_verifier.py`, `backend/speech/tts_service.py`, `backend/api/voice_ws.py`, `backend/api/v1_routes.py`, `backend/ai/ollama_client.py`)

---

## 1. Verified Root Causes

1. **Energy-Only VAD (`0.006` RMS) Triggering on Noise & Echo:**
   - Pure RMS thresholding at `0.006` (`0.0111` during `ai_speaking`) had no neural speech classifier, so fan noise (`~0.01` RMS), keyboard typing, mouse clicks, and leaked laptop speaker echo triggered false speech turns and self-interruption.
   - `faster-whisper` (`vad_filter=False`) also occasionally emitted low-confidence noise hallucinations (`"Thank you."`, `"You."`) when fed non-speech frames.
2. **Missing Generation-ID Fencing & Uncoordinated Audio Playback:**
   - `frontend/src/app/voice/page.tsx` used per-chunk `HTMLAudioElement` (`new Audio(dataURI)`) and lacked centralized stream/worklet/WebSocket/playback locking, allowing voice previews, overlapping turns, or duplicate chunks to play concurrently.
3. **Phrase Segmenter Stall & Misplaced LLM Timer (~6.59s Latency):**
   - `_pop_speakable_phrase` used `.match(buffer)` which stalled permanently whenever Ollama started with a short exclamation (`"Oh cool!"` < 12 chars), disabling incremental TTS (`first_phrase_ms: None`), while `llm_latency_ms` was measured after `await tts_task`.

---

## 2. Files Created & Modified

| File | Summary of Changes |
| --- | --- |
| `frontend/src/lib/audioSessionManager.ts` *(new)* | Centralized `AudioSessionManager` & `AudioPlaybackManager`: enforces 1 active `MediaStream`, 1 `AudioWorkletNode`, 1 `WebSocket`, `generationId` + `audioChunkId` deduplication, gapless `AudioContext` `AudioBufferSourceNode` scheduling, and blocks external audio / voice preview during calls. |
| `backend/speech/speaker_verifier.py` *(new)* | Optional, consent-gated local speaker verification (`24`-bin cepstral-normalized log-spectral voiceprint stored in `data/speaker_profile.json`, zero raw audio saved). |
| `backend/speech/vad_service.py` | Streaming **Silero VAD ONNX** (`faster_whisper.vad`, 512-sample / 32 ms windows with persistent LSTM state, `silero_threshold=0.60`), adaptive `noise_floor`, `min_speech_ms=200` (preserves `"Yes"`, `"No"`, `"Okay"`), playback-aware barge-in (`0.72` prob, `>= 0.032` RMS, `4`-frame streak, `300 ms` echo-tail cooldown), plus `rejected_noise_frames` / `rejected_echo_frames` telemetry. |
| `backend/speech/stt_service.py` | Extracts segment `no_speech_prob` alongside word confidences. |
| `backend/api/voice_ws.py` | Adds `session_id`, `turn_id`, `generation_id`, `audio_chunk_id`, `seq` to every audio chunk; guards `_tts_worker` against cancelled generations; filters Whisper noise hallucinations; integrates optional `speaker_verifier`; fixes `_pop_speakable_phrase` with `finditer()`; separates `llm_ms` from `tts_ms`. |
| `backend/api/v1_routes.py` | Adds `GET/POST/DELETE /api/v1/speech/speaker-profile` endpoints. |
| `backend/speech/tts_service.py` | Tunes Kokoro ONNX (`intra_op=8, inter_op=1, ORT_SEQUENTIAL, ORT_ENABLE_ALL`) + warm-up inference pass. |
| `backend/ai/ollama_client.py` | Persistent keep-alive `httpx.AsyncClient` connection pooling. |
| `frontend/public/audio-processor.js` | Monotonic `frameSeq` + fractional-phase 16 kHz mono PCM16 resampling + raw RMS/peak/dBFS metrics. |
| `frontend/src/app/voice/page.tsx` | Integrates `audioSessionManager`, `startingCallRef` lock, `frameSeq` deduplication, configurable `autoGainControl`, **Recognize My Voice (Optional)** enrollment/toggle/delete UI, and all 22 live audio diagnostics fields. |

---

## 3. Architecture: Previous vs. Improved

- **Previous:** Uncoordinated `getUserMedia` + `HTMLAudioElement` per chunk -> energy-only RMS VAD (`0.006`) -> Whisper -> stalled `_pop_speakable_phrase` -> batch 4.3s Kokoro TTS -> un-fenced `ai_audio_chunk`.
- **Improved:** `AudioSessionManager` (1 stream, 1 worklet `frameSeq`, 1 WS, 1 `AudioContext` playback queue) -> Silero VAD ONNX + adaptive noise floor + playback-aware echo guard -> optional local speaker verification -> Whisper + hallucination filter -> concurrent Ollama streaming + `finditer()` phrase segmentation -> Kokoro ONNX (`intra=8, inter=1`) with `generationId` + `audioChunkId` fencing.

---

## 4. Measured Results

### A. Before vs. After Latency
| Metric | Before | After |
| --- | --- | --- |
| **4-Turn WebSocket TTFA Median** | `6,592.6 ms` | **`2,217.1 ms`** (**2.97x faster**) |
| **4-Turn WebSocket TTFA P95** | `6,769.1 ms` | **`2,223.3 ms`** |
| **E2E Audio Fixture TTFA** | `6,005.3 ms` | **`1,907.0 ms`** (`stt=736.9 ms`, `llm_ttft=412.8 ms`, `first_phrase=673.2 ms`, `tts1=1,231.1 ms`, `23.1 tok/s`) |
| **30-Turn Warm Benchmark (`n=30`)** | *(Regression)* | **`2,622.1 ms` median** (`min=1,343.8 ms`, `avg=2,780.8 ms`, `p95=4,018.9 ms`) |

### B. Noise Rejection, Echo Suppression, Short Words & Speaker Verification (`pytest` — **12/12 PASSED** in `51.88s`)
- `test_silero_rejects_silence_fan_keyboard_and_music` — **PASSED**: 0 false utterances across complete silence, `0.010` RMS fan noise, impulsive keyboard typing, and `0.025` RMS multi-tone music.
- `test_quiet_speech_detected_and_speaker_echo_suppressed` — **PASSED**: Quiet speech (`0.0065` RMS) detected (`>= 10` speech hits + complete utterance); `0.012` RMS speaker echo during `ai_speaking=True` yielded `0` barge-in hits; `0.055` RMS genuine interruption triggered immediately.
- `test_short_words_yes_no_preserved_and_mouse_clicks_rejected` — **PASSED**: `"Yes."`, `"No."`, `"Okay."` all preserved; `40 ms` mouse clicks / door thuds rejected.
- `test_optional_local_speaker_verification` — **PASSED**: `am_adam` enrolled speaker accepted (`ok_same=True`, higher cosine similarity than `af_heart`); profile deletion verified.
- `test_websocket_generation_ids_and_chunk_ids_unique` — **PASSED**: Unique `generation_id`, `audio_chunk_id`, and `session_id` verified on live WebSocket.
- `test_browser_voice_call_ui_and_live_websocket` — **PASSED**: Headless Edge Playwright E2E verified with `0` console/page errors.

---

## 5. Automated vs. Physical Hardware Testing Status & Remaining Limitations

- **Verified via Automated / Simulated Tests (12/12 PASSED):** Silero VAD rejection (silence, fan, keyboard, mouse clicks, music, speaker echo), quiet speech, short words (`"Yes"`, `"No"`, `"Okay"`), local speaker verification, generation-ID uniqueness, 4-turn & E2E audio pipeline, and Playwright browser UI.
- **Pending User Physical Hardware Verification:** Live room testing on your Windows laptop with physical speakers vs. headphones, multiple people talking nearby, 50-turn / 30-minute physical endurance, and interactive **Recognize My Voice** enrollment at `http://localhost:3000/voice`.
- **Remaining Limitations:**
  1. Kokoro-ONNX runs on CPU (`~1.17s–1.23s` first-phrase latency) until system CUDA 13.x + cuDNN 9.x are installed for `CUDAExecutionProvider`.
  2. `LocalSpeakerVerifier` uses lightweight 24-bin spectral voiceprints (rather than `SpeechBrain ECAPA-TDNN`, which is not installed in `.venv`); it helps filter distinct nearby voices with zero latency overhead but cannot separate simultaneous overlapping speakers.
