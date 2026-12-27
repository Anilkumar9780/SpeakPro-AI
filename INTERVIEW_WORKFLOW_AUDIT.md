# SpeakPro AI — Interview Workflow Audit

## 1. Critical Bug Reproduced & Root Causes
**Reported issue:** Users successfully uploaded a CV but could not start an AI interview.

### Root Causes Found
1. **Backend hard gate on ATS / resume confirmation** (`backend/api/studio.py`):
   - `POST /api/v1/interviews/generate` rejected any request with a `resume_id` where `r.data.get("confirmed")` was falsy (`HTTP 409 Conflict: "Confirm resume information first"`).
   - Previously, `backend/tests/test_studio.py::test_ownership` explicitly enforced that HTTP 409.
   - Uploading a resume (`POST /api/v1/resumes/upload`) left `r.data = {}`, forcing users through the entire 8-stage SSE pipeline (including ATS scoring, job match, and LLM suggestions) plus manual confirmation before they could start an interview.
2. **Frontend hard gate & empty candidate name** (`frontend/src/app/ai-interview/page.tsx`):
   - The `AI Interviews` tab showed `"Review and confirm resume first"` instead of starting an interview whenever `id > 0 && !doc?.confirmed`.
   - Candidate name defaulted to `doc?.profile?.full_name || ""` without falling back to the signed-in user (`/api/v1/auth/me`), leaving the submit button disabled if parsing hadn't finished.
3. **Tab switch cancelled analysis stream**:
   - Uploading a CV jumped to `My Resumes` and started the 8-stage `analyze` stream. Switching tabs unmounted `Workspace`, calling `ctrl.abort()` and leaving the resume unconfirmed.
4. **Navigation label mismatch**:
   - Tab 3 was named `"Job Match"` instead of `"Job Match AI"`.

## 2. Fixes Implemented (Phase 1)
- Added lightweight, ATS-free `_ensure_extracted()` helper and `POST /api/v1/resumes/{id}/extract` in `backend/api/studio.py`.
- Removed the `confirmed` / ATS / template prerequisite from `POST /api/v1/interviews/generate`; extracts text/profile on the fly if missing and returns `workflow_state: "READY"`.
- Added resume management endpoints: `PATCH /api/v1/resumes/{id}/meta` (rename) and `POST /api/v1/resumes/{id}/duplicate`.
- Updated `frontend/src/app/ai-interview/page.tsx` to the exact 5 tabs (`Overview`, `My Resumes`, `Job Match AI`, `AI Interviews`, `Performance`), added dedicated `AIInterviewsLanding` view, removed the confirmation gate, prefilled candidate name from `/api/v1/auth/me`, and added legacy `?tab=ats` redirect + `frontend/src/app/ai-interview/ats/page.tsx`.
- Replaced `frontend/src/app/ai-interview/setup/page.tsx` with the 4-step **Interview Creation Wizard** (`Step 1: Resume`, `Step 2: Job Details`, `Step 3: AI Preparation`, `Step 4: Ready to Start`) with horizontal stepper, `localStorage` draft persistence, duplicate-creation guard (`useRef`), and zero ATS prerequisites.
