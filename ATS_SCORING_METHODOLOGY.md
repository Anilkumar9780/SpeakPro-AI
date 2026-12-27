# SpeakPro AI — ATS Scoring Methodology

## Core Principle
**ATS compatibility is an optional resume-optimization aid — never a requirement to start an AI interview.**

Scores are separated into three independent views:
1. **ATS Compatibility (Deterministic)**
   - Computed strictly in `backend/services/studio.py::ats()` without LLM hallucination.
   - Evaluates: readable text body, standard section headings, contact info (email & phone), education & dated employment ranges, detected skills, and parsing warnings (unreadable characters, repeated headings, inconsistent date formats, overlapping dates, missing contact details).
   - Different applicant tracking systems parse documents differently; this score is an estimated compatibility assessment, not a hiring guarantee.
2. **Resume Content Quality**
   - Computed in `backend/services/studio.py::quality()` and optional local LLM commentary (`improve()`).
   - Reviews summary specificity, action verbs, verifiable outcomes/metrics, and skill citations in work/project sections.
   - `conservative_edit()` blocks suggestions that invent new skills, companies, numbers, or remove negations (`not`, `never`, `no`).
3. **Job Description Match**
   - Computed only when a target job description or required skills list is supplied (`match()`).
   - Matches normalized skills and reports `matched`, `partial`, `missing` (missing evidence does not mean the candidate lacks the skill), and `clarify` items.
