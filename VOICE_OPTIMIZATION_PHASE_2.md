# FlexSpeak AI — Voice Optimization Phase 2 Report

## 1. Hardware & Baseline Configuration
- **CPU**: AMD Ryzen 5 8645HS (6 cores, 12 threads) | **RAM**: 15.23 GB
- **GPU**: NVIDIA GeForce RTX 3050 Laptop GPU (`6,144 MiB` VRAM, Driver `610.91`, CUDA UMD `13.3`)
- **Baseline (Phase 1 Report)**: `STT = 639.8 ms`, `LLM_TTFT = 600.7 ms`, `LLM_total_median = 1,892.5 ms`, `TTFA_median = 4,239.2 ms`

## 2. Phase 1: CPU vs. GPU TTS (`onnxruntime-gpu` & `onnxruntime-directml` Investigation)
Evaluated in an isolated venv (`ort_gpu_venv`) without altering the working `.venv`:
- **`onnxruntime-gpu` (`1.32.0`)**: Failed to initialize `CUDAExecutionProvider` (`cublasLt64_13.dll` missing — requires system CUDA 13.x Toolkit + cuDNN 9.x, which are not installed on this host); fell back to `CPUExecutionProvider` (`2,192.9–2,320.5 ms`).
- **`onnxruntime-directml`**: Failed during `InferenceSession` creation on Kokoro's dynamic ops.
- **Selected Stable Configuration (Config A)**: `LLM GPU (Ollama qwen3.5:4b, ~3,737 / 6,144 MiB VRAM)` + `STT CPU (Faster-Whisper base.en INT8)` + `TTS CPU (Kokoro-ONNX, intra_op_num_threads=6)`. `tts_service.py` automatically enables `CUDAExecutionProvider` if CUDA/cuDNN 13.x is installed later.

## 3. Before vs. After Latency (Measured `T0–T7` Pipeline)
- **End-of-Turn Detection (`T0 -> T1`, `eot_ms`)**: `805.9 ms`
- **Speech Recognition (`T1 -> T2`, `stt_ms`)**: `676.8 ms` (`base.en` INT8 CPU)
- **LLM First Token (`T3 -> T4`, `llm_ttft_ms`)**: **`467.0 ms`** (E2E audio turn) / **`758.6 ms`** (4-turn median)
- **4-Turn WebSocket TTFA (`TTFA_median` / `TTFA_p95`)**: **`3,888.3 ms` / `3,942.1 ms`** (down from `4,239.2 ms` / `4,467.2 ms`)
- **TTS Synthesis (`TTS_median`)**: **`2,725.3 ms`** (down from `3,834.6 ms` after `intra_op_num_threads=6` tuning)
- **Why `<1.5s` TTFA Target Is Not Yet Met**: Kokoro-ONNX runs on CPU (`~1.3–2.7s` per phrase) and `qwen3.5:4b` often streams 1st-sentence punctuation at ~1.5–2.5s; installing CUDA 13.x + cuDNN 9.x for `CUDAExecutionProvider` is required to push TTS under `300 ms`.

## 4. Phase 4: All 5 Kokoro Voices & 5 Speeds (Identical Sentence)
Sentence: `"That sounds interesting. How did you get started with software development?"`
- **Voices (`1.00x`)**:
  - `af_heart`: **`1,295.1 ms`** (`193,580` bytes) — **Selected Default (warmest, fastest)**
  - `am_adam`: **`1,667.3 ms`** (`189,484` bytes) — Best male option
  - `af_bella`: `1,680.0 ms` (`198,700` bytes)
  - `am_michael`: `1,857.1 ms` (`214,060` bytes)
  - `af_nicole`: `2,558.6 ms` (`288,812` bytes)
- **Speeds (`af_heart`)**: `0.90x = 1,719.8 ms`, `0.95x = 1,716.2 ms`, `1.00x = 1,706.7 ms`, `1.05x = 1,655.5 ms`, `1.10x = 1,589.0 ms`.
- **Audio Quality**: Added `-1.5 dBFS` peak normalization, 5ms edge fades (zero clipping/clicks), and tech-term pronunciation expansion (`Next.js`, `API`, `TTS`, `UI`, `CI/CD`).

## 5. Phase 5: 50-Turn Conversation Quality Examples
`test_phase5_conversation_quality_50_turns` (**PASSED**, 0 banned expressions):
- **T1 (AI App)**: *"Hey Alex, I am developing an AI application."* → *"Wow, that's awesome! Developing an AI app is such a huge and exciting project. What kind of problems are you trying to solve with it?"*
- **T11 (Correction)**: *"Actually, I meant the T20 match last night, not the test match."* → *"Ah, okay! The T20 one is way more intense. Was it super exciting or just a bit boring? Which team were you rooting for?"*
- **T14 (Earlier Topic Recall)**: *"Earlier I mentioned my AI app—should I launch it on Android first or Web?"* → *"For an AI app, launching on the web first makes sense since it's cross-platform and easier to demo. But if you have a strong mobile user base, maybe Android next? What matters more for your goal?"*
- *Observation*: Question ratio was `46/50` turns and occasional praise (`"Wow, that's awesome!"`) still appears in small 4B models.

## 6. Phase 6: Hindi & Hinglish Results
- `"I am working on a React application."` → `1,170.4 ms` (natural English follow-up)
- `"Mujhe English speaking improve karni hai."` → `1,365.0 ms` (*"Sure thing! We can chat about anything today—like cricket, movies, or your daily life..."*)
- `"Actually mujhe client meeting mein problem hoti hai."` → `1,195.8 ms` (*"Oh, that's tough! Client meetings can be super stressful sometimes..."*)
- **TTS Language Constraint**: Kokoro-82M (`en-us`) speaks English & phonetic Romanized Hinglish cleanly; Devanagari text is not supported by Kokoro's English G2P.

## 7. Real Microphone Testing Status & Rollback
- **Automated Tests Passed**: `test_voice_phase2_eval.py` (3/3), `test_voice_call.py` (6/6), `test_browser_voice.py` Playwright E2E (1/1, 0 console/page errors).
- **Physical Mic/Speaker & 30-Min Wall-Clock Endurance**: Simulated PCM16 fixtures & headless Edge fake audio were used for automated verification; physical mic/speaker echo and 30-minute continuous wall-clock testing require live user verification at **http://localhost:3000/voice**.
- **Rollback**: `.venv` retains CPU `onnxruntime==1.32.0` untouched; `ort_gpu_venv` was isolated in scratch.
