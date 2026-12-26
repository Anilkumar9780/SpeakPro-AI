# AI interview startup and turn handoff

Verified on Windows, 24 December 2026. The test profile was Anil Kumar, Frontend Developer (React / Next.js), HR Interview, 30 minutes, practice mode.

## Findings

* In `backend/api/ai_interview_routes.py`, `ai_interview_ws._stream_ai_question` originally started Ollama warmup, Whisper warmup and Kokoro warmup on connection. It waited for streamed Ollama text before starting actual speech. A 12-second timeout covered the token producer only. The fallback still needed speech inference. A completed stream with no content could return without a question or an error. The frontend's independent 18-second watchdog could replace a more specific error. On the original cold FastAPI run, Edge last received `GENERATING_FIRST_QUESTION` at 7.97 s and received no audio until 19.67 s, 14.50 s after connection initiation. Kokoro alone reported 10,013.8 ms on its first phrase. No Python exception accompanied this wait. The exact historical 18-second timeout did not occur during the two baseline browser runs, so its precise trigger remains unconfirmed.
* In `frontend/src/app/ai-interview/session/[id]/page.tsx`, `connectInterviewWebSocket` treated an empty playback queue as a finished question. Edge sent `ai_playback_ended` at 26.22 s, received the next audio chunk at 26.23 s, then received `WAITING_FOR_CANDIDATE` during that chunk. The cold run declared listening after only the greeting. This was a timing race, with no exception.
* After Whisper, `InterviewTurnManager.on_silence_frame` in `backend/services/interview_turn_manager.py` continued returning finalization actions for an already submitted answer. The receive loop canceled and restarted the next question on subsequent silent frames. In a live pre-guard run, Edge received 952 `GENERATING_NEXT_QUESTION` transitions and the database counter reached 478. No exception signaled the cancellation loop.
* The original running processes served a prebuilt frontend and non-reloading Uvicorn. During deployment, two different Next build IDs were observed on device check and session. Edge created a new document, losing the previous screen track and user-activated context. A consistent rebuild and restart restored same-document navigation. After that, simultaneous camera reopen tests produced `NotFoundError: Requested device not found` and `NotReadableError: Could not start video source`. The combined mic/camera request lost both inputs. Device check now transfers the verified stream to the room.
* An isolated sandbox test failed inside phonemizer's eSpeak DLL copy with `PermissionError: [Errno 13] Permission denied` in Windows Temp. SAPI returned zero bytes and reading the empty WAV raised `EOFError`. This was specific to sandbox permissions. Production Kokoro worked outside that sandbox. It is not evidence of a production eSpeak failure.

## Changes

* Device check preloads the ONNX session, creates and resumes playback during the Start click, and hands off media through `frontend/src/lib/aiInterviewTypes.ts`. The room can resume blocked playback with Enable Audio. It gates the countdown on started audio with a running context, schedules captions independently, and acknowledges only when both the matching completion event and the last source end have occurred. The generic watchdog was removed.
* The opening consists of a local personalized greeting and question. Neither requires Ollama or Whisper. The server reports question 1 when the first WAV is available, blocks early microphone input, and accepts speech after playback. It still uses Whisper for the candidate and streamed Ollama for the next question. A finalized answer cannot submit again on silence. Fresh speech can reopen the answer.
* `backend/speech/tts_service.py` serializes model loading, logs Kokoro failures and rejects empty fallback audio. Inference runs on worker threads. The interview handler reports turn failures and cancels and joins its workers. The normal frontend requests binary frames, while clients without the query parameter retain the base64 protocol.
* In development, expand **Interview diagnostics**. In a production build enable it for the test tab with `localStorage.setItem("interviewDiagnostics", "1")` before opening the room. Remove that key after testing. The panel shows readiness, generation, server counts, client counts, context state, playback, captions, listening and errors.

## Independent checks

`ollama list` did not contain the saved `qwen2.5:3b`. Its direct request at 22:46:24.769 IST returned `model 'qwen2.5:3b' not found` after 1.922 s, with no token. The existing resolver selects installed `qwen3.5:4b`. `ollama ps` showed 3.1 GB, 100% GPU, 4096 context. A direct streaming /api/chat request at 22:46:26.705 IST returned the first token "An" at 1.796 s and completed at 3.890 s. The response was "Anil, could you briefly describe your ideal working environment and what specific part of frontend development excites you the most?" No GPU allocation error or hung request was observed.

The production `tts_service.synthesize_wav` generated "Hello Anil. Could you introduce yourself?" independently of Ollama. Kokoro loaded the ONNX and voices files using CPUExecutionProvider. The result was 112,684 bytes, mono PCM16, 24,000 Hz, 2.347 s, generated in 10,939.6 ms with initialization. The temporary WAV is at `%TEMP%/anil-test.wav`.

The standalone `scripts/check_interview_ws.py` creates a session, POSTs /start, then connects. No client init message exists in this protocol. Times below are local. The server generated 496,728 WAV bytes, matching the received frames.

| Time | Event |
| --- | --- |
| 22:54:14.720 | REST start |
| 22:54:14.969 | ready, state_change SESSION_READY |
| 22:54:14.980 | state_change GENERATING_FIRST_QUESTION, opening_question, tts_started |
| 22:54:18.441 | state_change AI_SPEAKING |
| 22:54:18.458 | ai_audio_chunk with text and word timings, binary 127,020 bytes |
| 22:54:25.065 | ai_audio_chunk with text and word timings |
| 22:54:25.116 | binary 369,708 bytes |
| 22:54:25.119 | ai_complete |

## Browser evidence

Five isolated FastAPI runs on port 8010 used the actual Next.js app, Edge, a silent lead-in and a Kokoro-recorded React dashboard answer through Chromium's virtual microphone. Each received two opening WAVs, a running Web Audio signal, advancing captions, a decrementing timer, Question 1 of 12, a generation-specific playback acknowledgment, listening, a Whisper transcript, exactly one next-generation transition and nonzero second-turn playback. The first run used a fresh FastAPI process. The others reused the loaded model. These early probes stopped soon after second-turn playback began. A Windows asyncio connection reset (10054) was logged during browser teardown. Complete playback was checked separately below.

| Run | Socket open to first WAV | First WAV to listening | Whisper inference |
| --- | ---: | ---: | ---: |
| 18 | 2.21 s | 12.00 s | 2628.4 ms |
| 19 | 1.61 s | 11.61 s | 1332.5 ms |
| 20 | 1.54 s | 12.43 s | 1085.5 ms |
| 21 | 1.56 s | 11.83 s | 1132.7 ms |
| 22 | 1.65 s | 11.60 s | 1363.3 ms |

## Final five complete runs

The rebuilt production app on ports 3000 and 8000 ran five fresh interviews with Edge virtual screen, camera and WAV microphone devices. The same browser document stayed active. All five tests exited 0. Each verified fullscreen, sharing, timer, captions, Question 1 of 12, the first listening state before speech, one next-generation event, Question 2 of 12, a persisted transcript and a follow-up containing a question mark. Web Audio analysers connected alongside the actual destination measured nonzero samples for every source and observed each source ending with the context running. Times are seconds since the browser probe started, including device check. Bytes include WAV headers.

| Session | Start POST returned | Opening WAV 1 | Listening | Candidate speech | Next generation | Listening again | Q2 bytes | Lowest source peak |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 26 | 2.39 | 3.687 | 14.046 | 23.453 | 38.375 | 53.89 | 558168 | 0.84 |
| 27 | 1.86 | 3.078 | 13.703 | 22.844 | 38.328 | 49.594 | 411780 | 0.84 |
| 28 | 1.328 | 2.875 | 13.578 | 22.859 | 38.078 | 48.843 | 421976 | 0.84 |
| 29 | 2.516 | 4.016 | 16.109 | 23.172 | 38.344 | 50.906 | 538756 | 0.6677 |
| 30 | 2.562 | 5.265 | 17.593 | 22.843 | 38.171 | 49.578 | 494724 | 0.7878 |


### Trace from the first final run

The capture starts during device check. The microphone WAV contained 22 seconds of silence, an answer, then silence. Edge continued capturing the verified track across navigation. Each chunk below was followed by a separate binary frame.

```text
0.828 200 http://127.0.0.1:8000/api/v1/interviews/26/warmup
0.828 200 http://127.0.0.1:8000/api/v1/interviews/26
1.14 200 http://127.0.0.1:8000/api/v1/health
2.39 200 http://127.0.0.1:8000/api/v1/interviews/26/start
2.453 ws://127.0.0.1:8000/ws/interviews/26?audio=binary
2.453 fullscreen [True, True, ['closed', 'running']]
2.703 ready 
2.718 SESSION_READY 
2.718 GENERATING_FIRST_QUESTION 
2.718 opening_question 
2.718 tts_started 
2.734 200 http://127.0.0.1:8000/api/v1/interviews/26
3.687 AI_SPEAKING 
3.687 ai_audio_chunk Hello Anil. Welcome to your HR Interview.
3.687 binary 127020
5.984 ai_audio_chunk For the Frontend Developer (React / Next.js) position, could you introduce yourself and describe your recent experience?
6.031 binary 369708
6.031 ai_complete 
14.046 {"type":"ai_playback_ended","generation_id":"82893e303ca5"}
14.046 WAITING_FOR_CANDIDATE 
14.625 diagnostics Interview diagnosticsSession created PASSWebSocket connected PASSSession initialized PASSOpening question created PASSTTS started PASSTTS completed PASSAudio bytes 496728Chunks transmitted 2Chunks received 2Playback started PASSCaptions started PASSCandidate listening PASSAudioContext running
23.453 CANDIDATE_SPEAKING 
37.031 CANDIDATE_THINKING 
38.375 ANALYZING_ANSWER 
38.375 GENERATING_NEXT_QUESTION 
39.343 tts_started 
41.968 AI_SPEAKING 
41.984 ai_audio_chunk That's a solid start on optimizing performance with code
41.984 binary 153644
45.437 ai_audio_chunk splitting. Can you walk me through the specific tools or libraries you used to implement that split and how it impacted your build configuration?
45.484 binary 404524
45.484 ai_complete 
53.89 {"type":"ai_playback_ended","generation_id":"470d5fd7e4d0"}
53.89 WAITING_FOR_CANDIDATE 
54.109 playback [{'peak': 0.8399658203125, 'ended': True, 'state': 'running'}, {'peak': 0.8399658203125, 'ended': True, 'state': 'running'}, {'peak': 0.8399658203125, 'ended': True, 'state': 'running'}, {'peak': 0.8399658203125, 'ended': True, 'state': 'running'}]
I build React applications. My recent project was a dashboard for tracking customer orders. I improved page load speed by splitting the JavaScript bundle. That is all. That's a solid start on optimizing performance with code splitting. Can you walk me through the specific tools or libraries you used to implement that split and how it impacted your build configuration?
```

## Cold and warm Ollama verification

The existing portable Ollama process did not expose a server log file. A separate local Ollama instance on 127.0.0.1 port 11439 started with no loaded models. Its logs showed 33/33 layers offloaded to GPU and HTTP 200 for both streaming requests. The same requested prompt and resolved qwen3.5:4b model took 7.058 s to first token and 7.742 s to finish cold, including 6.842 s loading. Warm timings were 0.091 s and 0.716 s. The temporary server was stopped. The main Ollama instance was left running.

## Reproduction and limits

From the project root, use the running FastAPI and Next.js instances on 8000 and 3000. The browser test requires Microsoft Edge, Playwright, a speech WAV with leading and trailing silence, installed local Kokoro and Whisper assets, and a working chat model. The tests create and delete their own interview records.

```powershell
.venv\Scripts\python scripts/check_interview_ws.py
.venv\Scripts\python scripts/check_interview_browser.py "$env:TEMP\FlexSpeak-interview-test\answer.wav"
```

The production build and two focused turn-manager tests passed. The final five tests used a warm local model service. Cold FastAPI/Kokoro startup and cold Ollama streaming were measured separately. The probes used virtual devices, real application synthesis, real Whisper transcription and local Ollama inference. Signal measurements verify rendered browser audio through the end of every source. They cannot establish physical speaker volume, acoustic echo, or behavior with every hardware device. Captions were checked against progressive browser playback, without a phoneme-level timing measurement. The runs covered the opening and first follow-up, not the entire 30-minute session.
