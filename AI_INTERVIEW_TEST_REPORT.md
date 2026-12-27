# Interview Studio verification · 27 December 2026

## Results

| Check | Observed result |
| --- | --- |
| Frontend TypeScript | npm run typecheck passed |
| Next.js production build | Compose frontend image compiled, type checked and generated 42 static pages |
| Focused Python run | 18 passed, 3 deselected, 39 warnings. Includes timing, incomplete thought and duplicate silence processing tests. |
| Container | 15 Studio tests passed, 39 warnings. Both service images built. |
| Persistence | Created a synthetic database row in account 81234 inside a backend container on a fresh anonymous volume. After docker restart, the bytes matched and account 81235 could not read that row. |
| Signed-in browser | Edge via Playwright, Docker frontend on port 3022, temporary host API on 8022. STUDIO PASS. Synthetic account and email verification via development mailbox. |
| Full interview | Six core questions answered through a real local WebSocket, progress reached 100%, 6 of 6 reviewed. Seven practice activities, PDF generation and question retry verified. |

The local run selected test_studio.py plus test_ai_interview_turns.py with the expression "not websocket and not session_ui and not hr_and_tech". The three old cases assume an anonymous application. Separate signed-in scripts exercised browser and WebSocket behavior. This was not a run of every repository test. The container suite overlaps the local suite. Warnings included SQLite model datetime deprecations and pytest event-loop configuration.

## End-to-end evidence

The browser uploaded a synthetic DOCX, reviewed extracted information, confirmed the profile, accepted and undid an edit and opened the ATS preview. The API saved the improved text as a separate revision, checked that original text was unchanged and exported both PDF and DOCX. Download code verifies text by reparsing it. The PDF was uploaded and analyzed separately. The DOCX scored 95 with overlapping dates and a missing phone. Two explicit skill requirements matched. A second comparison in the UI used Python, React.js and preferred Docker.

A generated HR session reached device verification and fullscreen startup. The browser scheduled real Kokoro opening audio without waiting for candidate speech. A simulated microphone-ended event produced the recovery notice. A second WebSocket replayed the question and submitted a scripted text answer. Reopening the socket showed one completed question. The short HR report scored 53.1 with technical knowledge unavailable. Evaluation retrieval, history, PDF, weak-topic retry and resume deletion with subsequent 404 passed. The 30-second duration in this smoke test was supplied by the script.

The separate managerial interview exercised a ten-minute plan at accelerated speed. The first answer used two locally synthesized PCM segments with a 1.9-second gap followed by silence. Real Faster Whisper returned “We organized a planning meeting because. The team was missing deadlines. That is my answer.” Both segments were combined into one stored response, despite a punctuation error. The follow-up referenced the planning meeting and missed deadlines. Five remaining answers were sent through the test-only text pathway. The client acknowledged audio programmatically. It checked that transmitted chunk IDs were unique. The scored run produced 30/100 and an 8,380-byte report. These numbers describe synthetic examples only.

## Timings

| Measurement | Sample |
| --- | ---: |
| Local analysis including job | 7.03 s |
| Opening preparation including Kokoro | 3.66 s |
| Final browser socket creation to running playback callback | 457 ms |
| Whisper segments | 753 ms and 635 ms |
| Speech input start to next WAV in accelerated PCM test | 5.41 s |
| Four text replies to next WAV | 4.59, 4.47, 4.47 and 3.09 s |
| Six-answer evaluation | 63.08 s |

The browser measurement excludes device preparation and hardware output latency. It is a Web Audio scheduling observation. The accelerated PCM test is not wall-clock conversational latency. No physical mouth-to-ear or caption drift measurement was made. Model speed varied between runs. Existing Whisper initialization checked Hugging Face model metadata. Inference used local Ollama, Faster Whisper and Kokoro. The test did not establish fully disconnected startup.

## Failures, changes and remaining limits

- An initial full run received feedback but no numeric category ratings. The final grading prompt identifies the schema explicitly. Supported question scores can provide a labeled fallback. Unsupported or timed-out responses stay unscored.
- A generated opening conflated two employers and a desired role. The opening now uses limited facts. A subsequent HR question probed Docker. The nontechnical path now excludes technical job gaps and project prompts. The final HR follow-up asked about prioritizing scheduling conflicts. These guards cannot guarantee that every model claim is correct.
- One PDF pass encountered the model timeout when mixing two test event loops. Repeating it on the browser server loop passed. A separate unit test injected a timeout to check fallback behavior. Invalid IDs, malformed model rows, embedded instructions, oversized text, unreadable files, scans, missing experience, overlapping dates, graduate profiles and two-column extraction have focused coverage.
- The Edge virtual video returned ready state 4, width 2 and advancing time, with a black preview. Camera image quality is unverified. No physical camera, microphone, speaker, screen capture or hardware unplug test was performed. The simulated disconnect used an ended event. Device-dependent echo, noise and recovery need physical testing.
- The complete six-answer run preceded the final HR-only filtering and prompt tightening. Difficulty escalation was tested as a policy decision, not as a live lead-level interview. The suite checked unique transmitted chunks but did not inject duplicated audio into a live physical device. No full reverse-proxy stack, load testing or comparison against a commercial ATS was undertaken.

## Reproduction

Use the existing virtual environment and local models. Run python -m backend.scripts.check_interview_speech for the generated-speech test. For Edge, run the built frontend image on localhost port 3022 with its API origin configured for localhost port 8000. Run python -m backend.scripts.check_studio from the repository root. The script redirects only its browser requests to the temporary test API and writes screenshots under studio-evidence. Use synthetic data.

[Before](studio-evidence/before.png) · [After](studio-evidence/after.png) · [Review](studio-evidence/review.png) · [Matching](studio-evidence/match.png) · [Devices](studio-evidence/devices.png) · [Room](studio-evidence/room.png) · [Report](studio-evidence/report.png) · [History](studio-evidence/history.png)
