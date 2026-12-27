"""Phase 4 tests for My Resumes ATS Optimization Workspace, 6 templates, draft persistence, and styled PDF export."""

from __future__ import annotations

import io
from docx import Document
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pypdf import PdfReader

from backend.api.studio import router as studio_router
from backend.core.config import settings
from backend.database.account_data import account_id


def _make_long_resume_docx() -> bytes:
    d = Document()
    d.add_paragraph("Anil Kumar")
    d.add_paragraph("anil@example.com | +91 9876543210")
    d.add_paragraph("Summary")
    d.add_paragraph("Senior software engineer focused on React, Next.js, and FastAPI voice systems.")
    d.add_paragraph("Skills")
    d.add_paragraph("Python, FastAPI, React.js, Next.js, TypeScript, Docker, PostgreSQL, Redis")
    d.add_paragraph("Experience")
    for idx in range(1, 20):
        d.add_paragraph(f"Engineer at Company{idx} | Jan 2020 - Dec 2024")
        d.add_paragraph(
            f"Built scalable module {idx} with FastAPI, React, and automated testing for international teams."
        )
    d.add_paragraph("Education")
    d.add_paragraph("B.Tech Computer Science")
    buf = io.BytesIO()
    d.save(buf)
    return buf.getvalue()


def test_templates_draft_and_multipage_styled_pdf_export(tmp_path, monkeypatch) -> None:
    monkeypatch.setattr(settings, "data_dir", tmp_path)
    app = FastAPI()
    app.include_router(studio_router)
    c = TestClient(app)

    tok = account_id.set(940101)
    try:
        # 1. All 6 templates returned
        tpls = c.get("/api/v1/resumes/templates")
        assert tpls.status_code == 200
        ids = [t["id"] for t in tpls.json()]
        assert ids == [
            "classic_professional",
            "modern_minimal",
            "software_engineer",
            "executive",
            "clean_ats",
            "fresher",
        ]

        # 2. Upload long DOCX
        orig_bytes = _make_long_resume_docx()
        up = c.post(
            "/api/v1/resumes/upload",
            files={
                "file": (
                    "long_cv.docx",
                    orig_bytes,
                    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                )
            },
        )
        assert up.status_code == 200, up.text
        rid = up.json()["id"]

        # 3. Save draft without altering original file bytes
        draft_res = c.patch(
            f"/api/v1/resumes/{rid}/draft",
            json={
                "draft_text": "Anil Kumar\nanil@example.com\nSkills\nPython, React.js\nExperience\n"
                + "\n".join(
                    f"Built production service {i} using Python and React.js." for i in range(60)
                ),
                "selected_template": "software_engineer",
                "suggestion_decisions": {"0": "accepted"},
            },
        )
        assert draft_res.status_code == 200, draft_res.text

        raw_res = c.get(f"/api/v1/resumes/{rid}/file")
        assert raw_res.status_code == 200
        assert raw_res.content == orig_bytes

        # 4. Export styled PDF for all 6 templates & verify selectable text + multi-page support
        for tpl in ids:
            exp = c.post(
                f"/api/v1/resumes/{rid}/export-styled",
                json={
                    "template": tpl,
                    "font_family": "Helvetica",
                    "font_size": 10.5,
                    "line_spacing": 1.35,
                    "margin_pt": 48,
                    "accent_color": "#6d28d9",
                    "filename": "Anil_Senior_Dev_Resume.pdf",
                },
            )
            assert exp.status_code == 200, exp.text
            assert exp.headers["content-type"] == "application/pdf"
            assert exp.headers.get("X-PDF-Selectable") == "true"
            assert int(exp.headers.get("X-PDF-Pages", "0")) >= 2
            reader = PdfReader(io.BytesIO(exp.content))
            extracted = "\n".join((p.extract_text() or "") for p in reader.pages)
            assert "Anil Kumar" in extracted
            assert "React.js" in extracted

        # 5. Cross-user isolation
        other = account_id.set(940102)
        try:
            assert c.get(f"/api/v1/resumes/{rid}/file").status_code == 404
            assert (
                c.patch(
                    f"/api/v1/resumes/{rid}/draft",
                    json={"draft_text": "hack", "selected_template": "clean_ats"},
                ).status_code
                == 404
            )
            assert (
                c.post(
                    f"/api/v1/resumes/{rid}/export-styled",
                    json={"template": "clean_ats"},
                ).status_code
                == 404
            )
        finally:
            account_id.reset(other)
    finally:
        account_id.reset(tok)
