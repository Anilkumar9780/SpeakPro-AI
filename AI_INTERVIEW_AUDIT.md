# Interview Studio audit · 27 December 2026

Reviewed the existing Next.js Studio, advanced setup, device and live routes, result/history screens, FastAPI handlers, speech and model services, account routing, SQLite schemas and Compose deployment before changes. The findings below are source observations unless identified as measured.

| Priority | Location and cause | Recommended change |
| --- | --- | --- |
| Critical | backend/api/ai_interview_routes.py writes an answer and advances the count before next-question generation can be cancelled on resumed speech. An interrupted partial answer can survive reconnection. | Roll back interrupted answer revisions and derive counts from finalized answers. |
| High | device-check/page.tsx posts warmup and prepare, which also warms models in orchestration/orchestrator.py. The result is ignored. The socket falls back to a generic introduction if it races preparation. | Single preparation request, ready gate, error and retry, account-scoped cache. |
| High | services/ai_interview_service.py interpolates document fields into the system message. Legacy extraction accepts unverified model fields. Setup seeds a developer title and two years. | Separate instructions from evidence, remove unsupported defaults, share grounded extraction. |
| High | services/studio.py matches raw text even when the candidate corrected a skill. Generic terms and substring matching can overstate support. Job and profile updates can lose traceability. | Match reviewed evidence, show supporting text and preserve immutable interview context. |
| High | api/ai_interview_routes.py uses answer length and section position to choose a single follow-up. Role and difficulty barely affect the plan. No competency-specific criteria. | Build per-core question plans and use intent, coverage and time to select probes. |
| High | services/ai_interview_service.py rates a batch without checking evidence per criterion. A missing result can be silently omitted. | Validate structured output, quote recorded answers, omit unsupported metrics and distinguish unavailable results. |
| High | session/[id]/page.tsx displays fallback text even when WAV decoding fails. Acknowledgement depends on client generation state. No explicit handling for microphone loss. | Tie captions to scheduled playback, deduplicate chunk IDs and provide recovery. |
| Medium | studio.py reports warnings as strings, caches analysis without source evidence and exports without checking the rendered document. | Attach section references and validate round trips. |
| Medium | Studio overview displays placeholder metrics for first-time visitors. Job controls appear during profile review. Results lack question practice and a schedule. | Stage onboarding, matching and feedback separately. |
| Medium | Long inference and background feedback share Ollama. The interview socket does not register live work with the existing scheduler. | Defer other analysis while an interview is active. Keep detailed grading after completion. |
| Medium | AccountBoundary and account_data.py already isolate records. Prepared audio is keyed by account and interview, but session updates can leave stale audio. | Retain account boundaries and invalidate cached preparation on changes. |
| Low | History comparison includes unrelated roles and exact repeated strings, which can exaggerate patterns. | Compare equivalent attempts and show evidence without claiming mastery. |

No fabricated numeric fallback found in current ATS or report code. Blank reports are unscored. The existing SpeechCaptionSyncManager, worklet, noise suppression, adaptive VAD, Faster Whisper, Kokoro and playback bridge remain the integration points. No need for a second application or authentication flow.

Hardware checks returned Ryzen 5 8645HS, 16,357,117,952 bytes of host memory and an RTX 3050 Laptop GPU with 6144 MiB total and 2267 MiB free at inspection. Ollama listed Qwen 3.5 4B and 2B and an embedding model. Compose uses named persistent data and model volumes. Use isolated test volumes only.
