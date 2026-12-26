# FlexSpeak AI — AI Interview Turn, Caption Sync & UI Cleanup Report

**Date:** 2026-12-24  
**Scope:** AI Interview Live Session Module (`backend/services/interview_turn_manager.py`, `backend/speech/turn_detector.py`, `backend/services/ai_interview_service.py`, `backend/api/ai_interview_routes.py`, `frontend/src/lib/speechCaptionSync.ts`, `frontend/src/app/ai-interview/session/[id]/page.tsx`)

---

## 1. Verified Root Causes

1. **Question Text Appeared Before AI Audio Playback:**
   - `ai_interview_routes.py` streamed raw `ai_token` events directly to the UI before TTS chunks were synthesized or played, and `ai_complete` overwrote `currentQuestion` immediately.
2. **Premature AI Interruption During Candidate Thinking Pauses:**
   - `ai_interview_ws` previously used a fixed `1100 ms` VAD silence timeout and immediately dispatched `_stream_ai_question` on every single utterance segment, cutting off candidates who paused 1.5–4 seconds to think or spoke in multiple segments.
3. **Cluttered Live Interview UI:**
   - The session room displayed candidate live transcripts below the interviewer question, a bottom text input + Send button, Repeat Question, manual Pause, and manual Fullscreen toggle buttons.

---

## 2. Files Created & Modified

| File | Summary of Changes |
| --- | --- |
| `backend/services/interview_turn_manager.py` *(new)* | Implemented 10-state `InterviewState` machine (`INITIALIZING`, `GENERATING_QUESTION`, `AI_SPEAKING`, `WAITING_FOR_CANDIDATE`, `CANDIDATE_SPEAKING`, `CANDIDATE_THINKING`, `FINALIZING_ANSWER`, `ANALYZING_ANSWER`, `GENERATING_FOLLOWUP`, `INTERVIEW_COMPLETED`), `AnswerBuffer` continuous multi-segment accumulator, `merge_transcript_segments()`, and adaptive `0–1500 / 1500–3000 / 3000–4500 / 4500–7000 ms` silence evaluation. |
| `backend/speech/turn_detector.py` | Added interview incomplete-thought patterns (`"actually, we are using"`, `"the main reason is"`, `"first of all"`, `"let me think"`, `"for example"`, etc.) and `is_explicit_completion()` (`"that's all from my side"`, `"that is my answer"`, `"i think that covers everything"`, etc.). |
| `backend/services/ai_interview_service.py` | Updated `ALEX_INTERVIEWER_SYSTEM_PROMPT` to forbid generic filler phrases and premature answers; added `compute_wav_duration_and_word_timings()` for weighted per-word caption timestamps. |
| `backend/api/ai_interview_routes.py` | Removed `ai_token` pre-audio streaming; attached `sessionId`, `questionId`, `generationId`, `chunkId`, `audioDuration`, and `wordTimings` to `ai_audio_chunk`; integrated `InterviewTurnManager` with cancellation if candidate resumes speaking during processing; emitted `state_change` status labels. |
| `frontend/src/lib/speechCaptionSync.ts` *(new)* | Implemented `SpeechCaptionSyncManager` driven by `AudioContext.currentTime` (`requestAnimationFrame`) so words reveal progressively only as each scheduled audio chunk plays, freezing/clearing on barge-in and keeping the full question visible once spoken. |
| `frontend/src/app/ai-interview/session/[id]/page.tsx` | Wired `SpeechCaptionSyncManager`; removed candidate live transcript, text input, Send, Repeat Question, manual Pause, and manual Fullscreen buttons; centered interviewer content; added accurate `state_change` status labels and audio-reactive candidate voice indicator. |

---

## 3. Automated & Browser Test Results

Command:
```powershell
.\.venv\Scripts\python.exe -m pytest backend\tests\test_ai_interview_turns.py backend\tests\test_ai_interview.py -v -s
```
Result: **5 passed in 119.55s**
- `test_word_timings_and_duration_sync` — **PASSED** (exact WAV duration + weighted per-word timings)
- `test_interview_turn_manager_pauses_incomplete_thoughts_and_merging` — **PASSED** (8s initial silence ignored; 1s/2s/4s incomplete-thought pauses preserved; 5 segments merged without duplicates; resumption during `ANALYZING_ANSWER` cancels back to `CANDIDATE_SPEAKING`; explicit completion phrases recognized)
- `test_websocket_no_pre_audio_tokens_and_chunk_metadata` — **PASSED** (0 pre-audio `ai_token` events; `questionId`, `generationId`, `chunkId`, `audioDuration`, `wordTimings` verified on live `WS /ws/interviews/{id}`)
- `test_interview_session_ui_removed_controls` — **PASSED** (Playwright verified removed controls are absent and `End Interview` is present)
- `test_ai_interview_lifecycle_docx_ws_coding_and_report` — **PASSED** (full E2E interview lifecycle, DOCX extraction, coding sandbox, and report)

Frontend build: `npm.cmd run typecheck` and `npm.cmd run build` exited with code `0`.

---

## 4. Remaining Limitations
- Word-level caption timings use Kokoro WAV duration + weighted word-length/punctuation distribution rather than forced phoneme alignment; synchronization stays smooth across speaking speeds without adding blocking alignment latency.
- Physical microphone multi-turn 12-question live room testing in your browser is ready for your interactive verification at `http://localhost:3000/ai-interview`.
