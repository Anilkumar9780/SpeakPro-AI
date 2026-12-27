# Estimated ATS compatibility

This is an estimated compatibility assessment. Different applicant tracking systems may parse and evaluate resumes differently.

The assessment describes what the local extractor could read. It cannot predict ranking or selection. The system never uses interview scores, a job description, the user's corrections or an LLM response to calculate this number.

## Rule set 1

| Check | Maximum | Calculation |
| --- | ---: | --- |
| Readability | 25 | Half scales from zero to 30 words, half requires no detected damaged characters or unreadable pages. |
| Structure | 20 | One third per distinct recognized heading, capped at three. |
| Contact | 10 | Five each for a parsed email and phone. |
| Education and employment | 15 | Equal credit for an education section with content and at least one employment date range. If there is no work section with content, education carries all 15 points. |
| Skills | 10 | At least one recognized skill or listed entry. |
| Reading order | 15 | Deduct half for repeated headings and half for unreadable pages. |
| File accessibility | 5 | Successfully opened and read. |

Category points are rounded to two decimals, summed and rounded to an integer. Files without readable text, locked PDFs and failed extractions receive no score. An empty work history is appropriate for some graduates. No absence of work is inferred from a missing section. Editing reviewed fields changes interview context. Save revised text as a new document to change its parsing score.

Confidence is Low for critical findings or corrupted characters, Review for other warnings or fewer than 30 words, and High otherwise. These are risk labels, not probabilities. A readable table, image, column or color has no automatic penalty. Visual order is estimated from text spacing and document structure. Preview the extracted order, especially with complex layouts. URL checks are syntactic and never open links. Image-only files require OCR before resubmission.

## Job match

The separate job match requires a nonblank description or explicit requirements. Default category weights are 40 for required skills, 25 for experience, 20 for responsibilities, 10 for preferred qualifications and 5 for other requirements. Override these through the job payload's weights object using required, experience, responsibilities, preferred and other. Only categories with items contribute. A zero denominator produces no score.

Equivalent names are normalized. A direct match earns 1, partial matches earn 0.5, and missing or ambiguous evidence earns 0. Average within each category, weight the averages, divide by total applicable weight, then multiply by 100 and round. Semantic suggestions require a verbatim quote in the document and count at most as partial evidence. This step can vary with the local model. Extra skills are displayed separately. Missing evidence says nothing conclusive about ability.

Recognized employment ranges are merged by month. Year-only dates use January and present uses the current month. Experience is an estimate of elapsed time, with overlapping intervals counted once. Confirm it before practice.

## Interview estimates

The local model evaluates batches of up to three recorded answers. The application rejects invalid scores and unsupported criteria. It averages each criterion across evaluated answers, then computes a weighted mean of available criteria. Configure RUBRIC_WEIGHTS and PRACTICE_RUBRICS in backend/services/ai_interview_service.py. HR and behavioral interviews exclude technical knowledge. Scores are coaching estimates based on transcripts only. Camera, accent, screen and appearance are excluded.
