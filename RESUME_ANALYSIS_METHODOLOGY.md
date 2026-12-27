# Resume analysis methodology

## Ingestion and safety

The Studio stores each original and revision in the signed-in user's SQLite database. Browser upload progress reflects bytes sent. The server validates extension, size and signature, checks DOCX archive structure, rejects embedded packages and VBA files, then parses the document. It never opens URLs or runs document macros. Large archives, PDFs over 30 pages and extracts above 80,000 characters are rejected. A successful upload does not imply successful extraction.

The existing pypdf layout extractor provides a text-order preview and avoids another native runtime. python-docx reads paragraphs, tables and common header/footer content. PyMuPDF and pdfplumber are alternatives for coordinate-level layout reconstruction. Neither was added or benchmarked. No local Tesseract executable was found. Image-only pages are flagged and files with no readable body need OCR before retry. No external OCR service is called.

## Claims and review

Common English headings group contact details, summary, skills, employment, projects, education, certificates, achievements and languages. Employers and titles use delimiter patterns. Dates are merged as elapsed month intervals. A missing duration stays unknown. Header, headline and responsibility heuristics require review. Claims expose the source field, value, section and a matching line where available. Explicit text is resume_stated, calculated data inferred, ambiguous fields uncertain and empty values missing. Candidate confirmation records acceptance of nonempty fields. It does not independently verify them.

## Separate reviews

1. File compatibility uses the original text and deterministic rules in ATS_SCORING_METHODOLOGY.md.
2. Content quality gives section-specific observations and questions. Local model writing feedback uses a bounded excerpt of 6,500 characters. Edits must match existing source text and pass vocabulary, numeric and negation checks. A candidate can edit, accept, ignore or undo a change. Any paraphrase still needs review for changes of meaning.
3. Job matching uses reviewed fields after confirmation. Exact normalized names, supporting excerpts, missing evidence and uncertainty are shown separately. A semantic check can use the first 6,000 characters and up to 20 uncertain requirements. An excerpt alone does not establish competence.

Edits create a new DOCX revision. Generated resume PDF and DOCX downloads are re-extracted and checked against the saved text after whitespace removal. If a font or layout changes a character the download can be refused. Original bytes remain downloadable. No visual fidelity or OCR accuracy is implied.

## Snapshot policy

A generated interview stores a profile snapshot, target job, content hashes, difficulty, earlier attempt references, weaknesses and question metadata in its existing interview plan JSON. Edits to the original version do not update a running plan. Explicit document deletion clears linked source data and resets the plan. Independent interview transcripts, job descriptions and reports remain until the user deletes those interviews.
