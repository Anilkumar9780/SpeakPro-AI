# FlexSpeak AI — Interview Startup & Fullscreen Fix Report

**Date:** 2026-12-24  
**Scope:** AI Interview Live Session Startup, State Machine, Timer, Audio/Caption Decoupling & Native Browser Fullscreen

---

## 1. Exact Root Causes Identified

1. **Premature `ANALYZING_ANSWER` Transition During Startup (`backend/services/interview_turn_manager.py`, `backend/api/ai_interview_routes.py`):**
   - While Question 1 was generating (`~1.5–2.5s`), `state["ai_speaking"]` was still `False` until the first TTS phrase finished synthesizing.
   - Microphone frames arriving during startup ran through `AdaptiveSmartVAD` and `InterviewTurnManager`, which lacked a `first_question_delivered` gate—causing startup mic noise to cancel Question 1 and transition into `ANALYZING_ANSWER` (`"Processing your answer"`).
   - Additionally, counting empty `AIInterviewTurn` placeholders (`question_text == ""`) could prevent opening question generation on reconnect.
2. **React `useEffect` Dependency Race & Suspended `AudioContext` (`frontend/src/app/ai-interview/session/[id]/page.tsx`):**
   - Unstable callback dependencies in the initialization `useEffect` could trigger premature cleanup/re-init, and `AudioContext` created inside async `useEffect` without a user-gesture resume could stay `"suspended"`.
3. **Timer Started Before First Question Audio:**
   - The countdown `setInterval` started immediately on mount (`!paused`) instead of waiting for `timerStarted` when the first AI question audio actually starts playing.
4. **Windows Taskbar Visible After Route Transition:**
   - Navigating from `/ai-interview/device-check` to `/ai-interview/session/[id]` could drop browser fullscreen; without a fullscreen entry gate on `/session/[id]`, the room rendered in a normal maximized window with the Windows taskbar visible.

---

## 2. Files Modified

| File | Changes |
| --- | --- |
| `backend/services/interview_turn_manager.py` | Implemented authoritative 14-state `InterviewState` (`INITIALIZING`, `CONNECTING`, `SESSION_READY`, `GENERATING_FIRST_QUESTION`, `AI_SPEAKING`, `WAITING_FOR_CANDIDATE`, `CANDIDATE_SPEAKING`, `CANDIDATE_THINKING`, `FINALIZING_ANSWER`, `ANALYZING_ANSWER`, `GENERATING_NEXT_QUESTION`, `PAUSED`, `COMPLETED`, `ERROR`) and `can_accept_candidate_audio()` gated by `first_question_delivered`. |
| `backend/api/ai_interview_routes.py` | Blocked mic VAD/turn processing before `first_question_delivered`; added 12s timeout + personalized role-aware opening question fallback; filtered empty `question_text` placeholders on connect; added `retry_question` handler. |
| `frontend/src/app/ai-interview/session/[id]/page.tsx` | Stabilized `useEffect([interviewId])`; decoupled audio playback from caption sync; added `timerStarted` gate (starts only on first audio chunk playback); added explicit **Enter Fullscreen & Start Audio** overlay (`requestFullscreen()` + `audioCtx.resume()` + `fullscreenchange`/`fullscreenerror` listeners); added 18s startup watchdog, `Retry Question` / `Reconnect` recovery banner, and structured `[AI_INTERVIEW_DIAG]` logs. |
| `backend/tests/test_ai_interview_turns.py` | Added `test_hr_and_tech_opening_question_ignores_startup_mic_noise` verifying HR & Technical interviews automatically generate Question 1 even with startup mic noise. |

---

## 3. Test Results

- **Frontend Typecheck & Build:** `npm.cmd run typecheck` and `npm.cmd run build` exited with code `0`.
- **`backend/tests/test_ai_interview_turns.py` (5/5 PASSED):**
  - `test_word_timings_and_duration_sync` — **PASSED**
  - `test_interview_turn_manager_pauses_incomplete_thoughts_and_merging` — **PASSED**
  - `test_websocket_no_pre_audio_tokens_and_chunk_metadata` — **PASSED**
  - `test_interview_session_ui_removed_controls` — **PASSED** (`1 passed in 40.25s`)
  - `test_hr_and_tech_opening_question_ignores_startup_mic_noise` — **PASSED**
- **`backend/tests/test_ai_interview.py` (1/1 PASSED in `130.41s`):**
  - `test_ai_interview_lifecycle_docx_ws_coding_and_report` — **PASSED**

---

## 4. Outstanding Items (Physical Hardware Verification)
- Physical Windows laptop verification of **Enter Fullscreen & Start Audio** (confirming Windows taskbar is hidden by native browser fullscreen), live speaker audio playback, and 5+ consecutive spoken turns is ready at `http://localhost:3000/ai-interview`.
