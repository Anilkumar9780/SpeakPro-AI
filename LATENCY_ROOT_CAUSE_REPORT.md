# FlexSpeak AI — Latency Root Cause & Optimization Report

**Date:** 2026-12-24  
**Scope:** Module 1 — Real-Time AI Voice Call (`backend/api/voice_ws.py`, `backend/speech/tts_service.py`, `backend/ai/ollama_client.py`, `frontend/src/app/voice/page.tsx`)

---

## 1. Exact Verified Bottlenecks & Root Causes of Regression

1. **Phrase Segmenter Regex Stall (`backend/api/voice_ws.py` — `_pop_speakable_phrase`)**
   - `_SENTENCE_SPLIT_RE.match(buffer)` only inspected the **first** punctuation boundary in the streaming LLM buffer.
   - Whenever `qwen3.5:4b` opened with a short exclamation (e.g., `"Oh cool!"` = 8 chars `< 12` or `"Sure!"` = 5 chars `< 12`), `_pop_speakable_phrase` returned `(None, buffer)` on **every subsequent token** for the entire response (`first_phrase_ms: None`).
   - As a result, **incremental TTS was completely disabled**: the entire 3-sentence response waited until Ollama finished generating, then Kokoro synthesized all sentences in a single ~4.3-second CPU batch.

2. **Misplaced `llm_latency_ms` Timer (`backend/api/voice_ws.py`)**
   - `llm_latency_ms` was measured **after** `await tts_task` instead of immediately after `ollama_client.stream_chat` completed.
   - This caused `llm_ms` (`6591.9 ms`) to include the full 4.3-second TTS synthesis time and falsely reported `tok_s = 5.3` instead of the true `~13–19 tok/s`.

3. **Suboptimal Kokoro ONNX Threading & Cold ONNX Graph (`backend/speech/tts_service.py`)**
   - `tts_service.py` used `intra_op_num_threads=6, inter_op_num_threads=2` without `ORT_ENABLE_ALL` / `ORT_SEQUENTIAL`, and `warmup()` only loaded the session without running a warm-up inference pass.
   - Benchmarking `2 / 4 / 6 / 8` intra-op threads and `1 / 2` inter-op threads on the Ryzen 5 8645HS showed **`intra_op=8, inter_op=1, ORT_SEQUENTIAL, ORT_ENABLE_ALL`** is fastest (`1,165.2 ms` vs `1,349.1 ms` on phrase 1; `1,737.2 ms` vs `1,866.3 ms` on phrase 2).

4. **Per-Request HTTP Client Creation (`backend/ai/ollama_client.py`)**
   - `OllamaClient` created a new `httpx.AsyncClient` on every `chat` / `stream_chat` call instead of reusing a persistent keep-alive connection pool.

5. **Frontend `<audio>` Data-URI Decoding & Buffering (`frontend/src/app/voice/page.tsx`)**
   - Playback used `new Audio("data:audio/wav;base64,...")` (`HTMLAudioElement`) per chunk, adding element creation, data-URI decoding, and inter-chunk gaps.
   - Replaced with direct PCM16 WAV decoding into the persistent `AudioContext` (`AudioBufferSourceNode` scheduled at `nextPlayTimeRef.current`) for gapless scheduling and immediate (< 20 ms) barge-in cancellation.

---

## 2. Code Changes Implemented

| File | Changes |
| --- | --- |
| `backend/api/voice_ws.py` | Rewrote `_pop_speakable_phrase` using `_SENTENCE_SPLIT_RE.finditer()` to scan past short exclamations and pop at natural sentence/clause boundaries (with a 65-char run-on fallback for phrase 1); moved `llm_latency_ms` measurement before `await tts_task`; added `tts_transmit_ms` (`T8`) instrumentation. |
| `backend/speech/tts_service.py` | Configured `intra_op_num_threads=8`, `inter_op_num_threads=1`, `ORT_SEQUENTIAL`, `ORT_ENABLE_ALL`; added a real `kokoro.create("Hi.", ...)` warm-up pass inside `warmup()`. |
| `backend/ai/ollama_client.py` | Added persistent keep-alive `httpx.AsyncClient` connection pooling (`max_keepalive_connections=4, max_connections=8`). |
| `frontend/src/app/voice/page.tsx` | Replaced `HTMLAudioElement` queue with persistent `AudioContext` `AudioBufferSourceNode` gapless scheduler (`scheduleWavOnAudioContext`); added `T9 -> T10` `frontend_playback_delay_ms` measurement and expanded Developer Diagnostics. |

---

## 3. Before vs. After Measurements

### A. 4-Turn Automated WebSocket Benchmark (`test_voice_call.py`)
| Metric | Before (Regression) | After (Fixed) | Improvement |
| --- | --- | --- | --- |
| **TTFA Median** | `6,592.6 ms` | **`2,237.2 ms`** | **2.95x faster** (`-4,355.4 ms`) |
| **TTFA P95** | `6,769.1 ms` | **`2,778.6 ms`** | **2.44x faster** (`-3,990.5 ms`) |
| **LLM TTFT Median** | `902.3 ms` | **`821.7 ms`** | `-80.6 ms` |
| **LLM Total Median** | `6,591.9 ms` *(included TTS)* | **`3,699.0 ms`** | True LLM time isolated |

### B. Real Speech Audio Fixture E2E (`test_real_speech_audio_pipeline_end_to_end`)
Input: `"Today I was working on my React project."` (16 kHz PCM16 streamed in 25 ms frames)
| Stage | Before | After |
| --- | --- | --- |
| **STT (`T1 -> T2`)** | `646.0 ms` | `655.3 ms` |
| **LLM TTFT (`T3 -> T4`)** | `592.9 ms` | **`443.1 ms`** |
| **First Phrase Ready (`T3 -> T5`)** | `None` *(stalled)* | **`765.6 ms`** |
| **TTS 1st Chunk (`T6 -> T7`)** | `4,243.8 ms` | **`1,652.3 ms`** |
| **LLM Total** | `6,007.1 ms` (`5.3 tok/s`) | **`1,254.0 ms` (`19.1 tok/s`)** |
| **First Audio (`TTFA`)** | `6,005.3 ms` | **`2,421.0 ms`** (**2.48x faster**) |

---

## 4. 30-Turn Warm Benchmark (`qwen3.5:4b` + Kokoro-82M CPU)

**Cold Warmup Turn (excluded from 30-turn stats):**  
`llm_ttft_ms = 855.6 ms`, `first_phrase_ms = 975.1 ms`, `tts_first_chunk_ms = 2,038.9 ms`, `ttfa_ms = 3,029.3 ms`

**30 Warm Turns (`n = 30`):**
| Metric | Min | Average | Median | P95 | Max |
| --- | --- | --- | --- | --- | --- |
| **TTFA (`ttfa_ms`)** | `1,343.8 ms` | `2,780.8 ms` | **`2,622.1 ms`** | `4,018.9 ms` | `5,569.0 ms` |
| **LLM TTFT (`llm_ttft_ms`)** | `611.5 ms` | `1,109.2 ms` | `1,188.1 ms` | `1,466.3 ms` | `1,962.4 ms` |
| **First Phrase (`first_phrase_ms`)** | `765.2 ms` | `1,441.1 ms` | `1,335.3 ms` | `1,818.6 ms` | `3,209.1 ms` |
| **TTS 1st Chunk (`tts_first_chunk_ms`)** | `572.5 ms` | `1,326.2 ms` | `1,173.5 ms` | `2,368.4 ms` | `2,835.4 ms` |
| **LLM Total (`llm_ms`)** | `1,408.8 ms` | `2,408.1 ms` | `2,283.2 ms` | `3,936.9 ms` | `4,114.5 ms` |
| **TTS Total (`tts_ms`)** | `2,637.3 ms` | `4,462.3 ms` | `4,618.0 ms` | `5,727.6 ms` | `6,924.6 ms` |
| **Generation Speed (`tok_s`)** | `8.1 tok/s` | `12.9 tok/s` | `13.1 tok/s` | `16.9 tok/s` | `19.5 tok/s` |

**Resource Utilization During Benchmark:**
- **CPU Average:** `65.3%` (AMD Ryzen 5 8645HS)
- **RAM Used:** `15.36 GB / 16.36 GB`
- **GPU VRAM:** `3,739 MiB / 6,144 MiB` (RTX 3050 Laptop GPU, `qwen3.5:4b` 100% GPU)

### Milestone Status
- **First Milestone (`< 3.0s` median first audio):** **ACHIEVED** (`2,237.2 ms` on 4-turn suite; `2,622.1 ms` across 30 warm turns).
- **Second Milestone (`< 2.0s` median) & Ideal (`< 1.5s` median):** Not yet achieved on CPU-only Kokoro (`~1,173.5 ms` median first-phrase TTS + `~1,335.3 ms` median first-phrase LLM).

---

## 5. Remaining Hardware Limitations & Recommended Configuration

1. **Kokoro-ONNX CPU Execution (`~1.17s` per first phrase):**  
   `CUDAExecutionProvider` requires system **CUDA 13.x Toolkit + cuDNN 9.x** (`cublasLt64_13.dll`), which are not installed on this Windows host. Installing CUDA 13.x + cuDNN 9.x will automatically activate `CUDAExecutionProvider` in `tts_service.py` and reduce first-phrase TTS from `~1,173 ms` to `~150–250 ms` (bringing median TTFA under `1.5s`).
2. **16 GB System RAM Pressure (`15.36 / 16.36 GB`):**  
   Running Ollama (`3.7 GB` VRAM) + Faster-Whisper + Kokoro + Next.js + browser simultaneously leaves minimal RAM headroom.
3. **Verification Status:**
   - **Automated & Simulated Tests:** `test_voice_call.py` + `test_browser_voice.py` — **7/7 PASSED** (`63.24s`), plus **30-turn warm benchmark** completed.
   - **Physical Microphone & Speaker Test:** Pending your live verification at `http://localhost:3000/voice`.
