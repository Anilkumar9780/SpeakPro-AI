# AI Interview Studio implementation

The existing /ai-interview route hosts the five Studio tabs. The application still uses the existing account boundary, FastAPI, Next.js, local model client, Kokoro and interview room. Studio does not change email, billing, login, Voice Coach or general dashboard routes.

| Phase | Implemented | Verification |
| --- | --- | --- |
| 1. Dashboard and upload | Account history, chart, empty states, version list, upload and delete | Account isolation and file rejection tests |
| 2. Extraction | PDF and DOCX text, job dates and overlap merging, reviewable fields | Structured fixture and extraction tests |
| 3. ATS | Seven weighted checks, findings and text preview | Repeated score and table tests |
| 4. Job matching | Role form, aliases, weighted requirement groups, local evidence checks | Six alias pairs and absent target tests |
| 5. Editing | Source-linked suggestions, accept, reject, edit, undo, version save, PDF and DOCX | Export round trips and browser interaction |
| 6. Personalization | Confirmed profile, job gaps, previous weak areas and role plan | Generation and unconfirmed profile tests |
| 7. Live progress | Answer-based count, section states, replay after reconnect, playback-based timer | State, timing and WebSocket checks |
| 8. Reports | Transcript-only evaluation, type-aware weights, retries, trend filters and PDF | Local model, report and history checks |

## Data and operations

- The additive schema migration registers studio_resume_versions with the existing SQLAlchemy metadata. Account database initialization uses create_all on first access. Existing interview tables and historical rows are retained. Restart the backend after installing the updated backend/requirements.txt or rebuilding the Docker images.
- Original bytes, extracted data, job, stages and review history live in the account SQLite file. Document removal deletes that version and clears linked extracted context. Other versions, interview transcripts, job descriptions in interviews and reports remain separately manageable. This is application deletion, not secure disk wiping.
- Upload progress uses browser transfer events. A POST response streams server-sent events and saves per-stage checkpoints. Parsing runs on a worker thread. Inference waits for active realtime turns reported by the orchestrator. Cancellation stops the stream. An already dispatched worker or local model request may take time to stop. Recovery uses saved stages. There is no separate persistent job worker.
- ATS results use the stored document and rules version. Job changes invalidate job matching and planning. Local AI feedback can be retried if unavailable. Generated text remains advisory.
- Practice plans scale to the chosen time. Score weights are in backend/services/ai_interview_service.py. Resume scoring and job weights are in backend/services/studio.py.

## Limits

PDF scans need local OCR before upload. Reading order, dates, skills and section boundaries use heuristics. Name, company and location detection depends on layout. Nonstandard formats need review. Preview and exports use extracted text and do not reproduce the source layout. The PDF exporter uses standard fonts and some scripts may need DOCX. Semantic evidence and rewrite prompts use bounded excerpts. Repetition checks catch normalized repeats, not every paraphrase. Check the test report before treating the system as production validated.
