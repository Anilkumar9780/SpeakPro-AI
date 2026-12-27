# Interview Studio test report

## Verified locally

| Check | Outcome |
| --- | --- |
| TypeScript and Next.js production build | Passed. All 42 static pages generated. |
| Focused Python tests | 13 passed, 3 legacy browser and socket cases deselected. Includes 10 Studio tests plus timing, incomplete speech and resubmission coverage. |
| Docker Compose | Configuration validated. Both production images built. 10 Studio tests passed in the isolated backend container. |
| Signed-in Edge | Passed against the Compose-built frontend and a temporary FastAPI account database. |
| Local model and voice | Real Ollama inference and Kokoro generation used. No mocked AI responses. |

The tests used synthetic candidate data. The two-account test exercised separate account databases, including read, delete, analysis, export and interview retry isolation. File fixtures covered single-column text, spaced PDF columns, a graphics-only PDF, a DOCX table, missing contact information, overlapping employment, a graduate, a long employment range, technical and nontechnical skills, malformed and empty input, and both export formats. The ATS rule test compared repeat results and checked that a table warning alone had no effect. Additional tests exercised all requested aliases, no-target scoring, guarded edits, duplicate and follow-up counts, unsupported HR criteria and no-answer reporting.

## Signed-in integration run

The browser uploaded a DOCX, waited for streamed completion, confirmed fields, accepted a suggestion, undid it and inspected extracted text. The API saved a separate revision and verified unchanged source text, repeated the ATS check, matched the two supplied requirements, exported PDF and DOCX, created a ten-minute senior HR plan and started a session. The input parsed at 95/100 with email but no phone. Python and React.js matched both requirements.

The socket generated opening audio with zero questions completed. A typed answer described resolving scheduling conflicts in a weekly meeting. The next question explored whether team members understood and agreed with the decision. The count reached one and stayed at one on reconnection. The test ended the interview early with a supplied 30-second timer reading. The practice estimate was 43.1. Technical knowledge and problem solving were unavailable. The script verified report PDF, analytics, evaluation retrieval, weak-topic retry, deletion and a subsequent 404.

## Findings and coverage limits

- An initial alias test exposed double expansion of Node.js. The corrected test passes.
- An earlier model response incorrectly described a 12-month tenure. The spoken question path now rejects numerical assertions and retries generation. The rerun avoided the claim. A filter cannot prove that every sentence from a language model is accurate.
- Local AI commentary overstated some structural problems. It is labeled separately from deterministic scores. Review suggested text against the source.
- The phonemizer emitted word-count mismatch warnings. The socket test acknowledged playback programmatically. It did not measure lip sync, human microphone quality, every camera or fullscreen path, or a full-length session.
- The Docker UI ran on port 3022 with a temporary host API on 8022. An occupied port and conflicting host Next.js artifacts prevented the first host browser attempts. The final Docker UI test passed. No full production proxy and Ollama container stack was deployed.
- Tests were focused. The complete historical repository suite, exhaustive format and language coverage, stress tests and all cancellation races remain unverified.

## Repeat checks

Run from the repository root with the project Python environment, local AI services, Edge and Python Playwright available. The browser check creates a local account using temporary storage and development mail.

```powershell
python -m pytest backend/tests/test_studio.py backend/tests/test_ai_interview_turns.py -k "not websocket and not session_ui and not hr_and_tech"
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend run build
docker compose -p speakpro-studio-check build backend frontend
docker run --rm -e DATA_DIR=/tmp/studio -e DATABASE_URL=sqlite:////tmp/studio.sqlite speakpro-studio-check-backend python -m pytest backend/tests/test_studio.py -q -p no:cacheprovider
docker run --rm -d --name speakpro-studio-check-ui -p 127.0.0.1:3022:3000 speakpro-studio-check-frontend
try { python -m backend.scripts.check_studio } finally { docker stop speakpro-studio-check-ui }
```
