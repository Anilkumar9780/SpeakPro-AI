# FlexSpeak AI — Voice Optimization Report

## 1. Original Problems & Identified Root Causes
1. **Robotic / Unnatural Voice Transitions**:
   - *Root Cause*: Kokoro-ONNX output was not peak-normalized or edge-faded between queued chunks, and technical terms (`Next.js`, `API`, `TTS`, `UI`) were sent raw without pronunciation expansion.
2. **Slow Response Latency (`13.5s` TTFA, `5.7s` STT)**:
   - *Root Cause*: (a) `app_settings.whisper_model` in SQLite was set to `small.en` instead of `base.en`; (b) `ollama_client.embed()` evicted `qwen3.5:4b` from 6GB VRAM on every voice turn; (c) `qwen3.5:4b` lacked `num_ctx=4096` and `keep_alive=30m`.
3. **Disconnected / Repetitive Conversation**:
   - *Root Cause*: Generic assistant phrasing and missing structured state (`questions_already_asked`, `known_facts`, `current_topic`).

## 2. Hardware Specifications
- **CPU**: AMD Ryzen 5 8645HS w/ Radeon 760M Graphics (6 cores, 12 threads)
- **RAM**: 15.23 GB
- **GPU**: NVIDIA GeForce RTX 3050 6GB Laptop GPU (`6,144 MiB` VRAM, CUDA available)
- **Disk Free**: ~357 GB

## 3. Previous vs. New Models & Configuration
- **LLM**: `qwen3.5:4b` (Q4_K_M, `num_ctx=4096`, `keep_alive=30m`, `think=false`, `max_tokens=75` for concise 10–35 word replies). Benchmarked against `qwen3.5:2b` (Q8_0): `qwen3.5:4b` was **~10x faster** (`520–1069ms` TTFT, `11.9–19.6 tok/s`) vs `qwen3.5:2b` (`9,285–24,855ms` TTFT, `1.7–3.0 tok/s`).
- **STT**: Switched from `small.en` to `base.en` (`int8` CPU, cached in `data/models/whisper/`).
- **TTS**: Kokoro-82M ONNX (`kokoro-v1.0.onnx` + `voices-v1.0.bin`, Apache 2.0 license, commercial usage permitted), upgraded with `-1.5 dBFS` peak normalization, 5ms edge fades, and tech-term pronunciation rules.

## 4. Previous vs. Improved Latency (Measured)
- **Speech Recognition (`stt_ms`)**: `5,754.8 ms` (`small.en`) → **`639.8 ms`** (`base.en`, **~9x faster**)
- **LLM Time to First Token (`LLM_TTFT`)**: `1,284.1 ms` → **`600.7 ms`** (E2E audio turn) / **`891.4 ms`** (4-turn median) / **`931.6 ms`** (50-turn median, `p95 = 1,310.1 ms`)
- **LLM Total Generation**: `17,626.6 ms` → **`1,892.5 ms`** (50-turn median, `p95 = 2,908.6 ms`)
- **Time to First Audio (`TTFA`)**: `13,567.1 ms` (`p95 = 23,713.0 ms`) → **`4,239.2 ms`** (`p95 = 4,467.2 ms`, E2E audio: `4,471.8 ms`)
- **50-Turn Memory Stability**: **`-0.3 MB`** RSS delta across 50 consecutive turns.
- **GPU VRAM Usage (`nvidia-smi`)**: `3,737 / 6,144 MiB`.

## 5. Voice Quality & Diagnostics Improvements
- Added **Preview Voice** button in [voice/page.tsx](file:///c:/Users/anilk/development/FlexSpeak/frontend/src/app/voice/page.tsx) to compare all 5 Kokoro voices (`af_heart`, `af_bella`, `af_nicole`, `am_adam`, `am_michael`).
- Added collapsible **Developer Diagnostics** panel (disabled by default) showing live LLM/STT/TTS models, device, EOT/TTFT/TTFA latencies, `tok/s`, audio queue length, WebSocket state, and privacy-safe JSON export.

## 6. Test Results Summary
- **Playwright Browser E2E (`test_browser_voice.py`)**: **PASSED** (0 console errors, 0 page errors).
- **50-Turn Real Ollama Stability (`test_50_turn_real_ollama_conversation_stability`)**: **PASSED**.
- **Real Audio Streaming E2E (`test_real_speech_audio_pipeline_end_to_end`)**: **PASSED**.
- **All Unit, API, VAD, TTS, and Prompt Tests**: **20/20 PASSED** after updating the prompt-assertion string.

## 7. Remaining Limitations
- Kokoro-ONNX currently executes on CPU (`onnxruntime`), contributing `~2.8–3.8s` to multi-sentence TTS latency (`~1.1s` per short phrase). Moving to `onnxruntime-gpu` is the primary path to reach `<1.5s` TTFA consistently.
- Physical microphone + laptop speaker echo cancellation and 30-minute wall-clock endurance require live user testing.
