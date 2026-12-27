"""Phase 2 regression & workflow tests for the AI Interview Studio pipeline.

Covers the 5 critical regression cases:
1. Start interview WITHOUT ATS analysis
2. Start interview WITH low ATS score
3. Start interview WHEN ATS failed / errored
4. Start interview WHILE optimization is incomplete
5. Start interview WITHOUT selecting a template

Plus PDF upload, DOCX upload, lightweight extraction, rename/duplicate, and cross-user isolation.
"""

from __future__ import annotations

import io
from docx import Document
from fastapi import FastAPI
from fastapi.testclient import TestClient
from reportlab.pdfgen.canvas import Canvas

from backend.api.studio import Resume, router as studio_router
from backend.core.config import settings
from backend.database.account_data import account_id
from backend.database.db import SessionLocal


def _sample_docx_bytes(name: str = "Anil Kumar") -> bytes:
    d = Document()
    for line in [
        name,
        "anil@example.com",
        "Skills",
        "Python, FastAPI, React.js, Next.js, TypeScript, Docker",
        "Experience",
        "Senior Engineer at CodeLogic | Jan 2022 - Present",
        "Built real-time WebSocket voice and interview apps.",
        "Education",
        "B.Tech Computer Science",
    ]:
        d.add_paragraph(line)
    buf = io.BytesIO()
    d.save(buf)
    return buf.getvalue()


def _sample_pdf_bytes(name: str = "Anil Kumar") -> bytes:
    buf = io.BytesIO()
    c = Canvas(buf)
    y = 750
    for line in [
        name,
        "anil@example.com",
        "Skills",
        "Python, React.js, Next.js, PostgreSQL",
        "Experience",
        "Software Engineer at FlexCorp | Jan 2021 - Present",
        "Education",
        "B.Tech IT",
    ]:
        c.drawString(50, y, line)
        y -= 20
    c.showPage()
    c.save()
    return buf.getvalue()


def _base_payload(resume_id: int | None) -> dict:
    return {
        "resume_id": resume_id,
        "focus_mode": "practice",
        "job": {
            "role": "Senior Full Stack Developer",
            "description": "Build Next.js and FastAPI applications.",
            "level": "Senior",
            "industry": "Software",
            "required": "React.js, Python",
        },
        "name": "Anil Kumar",
        "interview_type": "Technical Interview",
        "difficulty": "Senior",
        "duration_minutes": 30,
    }


def test_five_critical_interview_start_regressions(tmp_path, monkeypatch) -> None:
    monkeypatch.setattr(settings, "data_dir", tmp_path)
    app = FastAPI()
    app.include_router(studio_router)
    c = TestClient(app)

    tok = account_id.set(920101)
    try:
        # Upload PDF and DOCX
        pdf_res = c.post(
            "/api/v1/resumes/upload",
            files={"file": ("anil_cv.pdf", _sample_pdf_bytes(), "application/pdf")},
        )
        assert pdf_res.status_code == 200, pdf_res.text
        pdf_id = pdf_res.json()["id"]

        docx_res = c.post(
            "/api/v1/resumes/upload",
            files={
                "file": (
                    "anil_cv.docx",
                    _sample_docx_bytes(),
                    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                )
            },
        )
        assert docx_res.status_code == 200, docx_res.text
        docx_id = docx_res.json()["id"]

        # Regression 1: Start WITHOUT ATS analysis (brand-new PDF & DOCX)
        r1_pdf = c.post("/api/v1/interviews/generate", json=_base_payload(pdf_id))
        assert r1_pdf.status_code == 200, r1_pdf.text
        assert r1_pdf.json()["workflow_state"] == "READY"
        assert r1_pdf.json()["plan"]["total_core_questions"] == 12

        r1_docx = c.post("/api/v1/interviews/generate", json=_base_payload(docx_id))
        assert r1_docx.status_code == 200, r1_docx.text
        assert r1_docx.json()["workflow_state"] == "READY"

        # Lightweight /extract endpoint works standalone without ATS/LLM
        ext = c.post(f"/api/v1/resumes/{pdf_id}/extract")
        assert ext.status_code == 200, ext.text
        assert "Python" in ext.json()["profile"]["technical_skills"]
        assert "ats" not in ext.json()

        # Regression 2: Start WITH low ATS score (e.g., 15)
        with SessionLocal() as db:
            row = db.get(Resume, pdf_id)
            row.data = {**dict(row.data), "ats": {"score": 15, "confidence": "Low"}}
            db.commit()
        r2 = c.post("/api/v1/interviews/generate", json=_base_payload(pdf_id))
        assert r2.status_code == 200, r2.text

        # Regression 3: Start WHEN ATS failed / errored
        with SessionLocal() as db:
            row = db.get(Resume, docx_id)
            row.data = {
                **dict(row.data),
                "ats": {"score": None, "error": "ATS check timed out"},
                "step": 3,
            }
            db.commit()
        r3 = c.post("/api/v1/interviews/generate", json=_base_payload(docx_id))
        assert r3.status_code == 200, r3.text

        # Regression 4: Start WHILE optimization incomplete (confirmed=False, step=2)
        with SessionLocal() as db:
            row = db.get(Resume, docx_id)
            row.data = {**dict(row.data), "confirmed": False, "step": 2}
            db.commit()
        r4 = c.post("/api/v1/interviews/generate", json=_base_payload(docx_id))
        assert r4.status_code == 200, r4.text

        # Regression 5: Start WITHOUT template selected (and even without resume)
        r5 = c.post("/api/v1/interviews/generate", json=_base_payload(None))
        assert r5.status_code == 200, r5.text
        assert r5.json()["workflow_state"] == "READY"

        # Rename & duplicate resume endpoints
        ren = c.patch(
            f"/api/v1/resumes/{pdf_id}/meta",
            json={"name": "Anil_Senior_Dev"},
        )
        assert ren.status_code == 200, ren.text
        assert ren.json()["name"] == "Anil_Senior_Dev.pdf"

        dup = c.post(f"/api/v1/resumes/{pdf_id}/duplicate")
        assert dup.status_code == 200, dup.text
        assert dup.json()["parent"] == pdf_id

        # Cross-user isolation
        other = account_id.set(920102)
        try:
            assert c.get(f"/api/v1/resumes/{pdf_id}").status_code == 404
            assert c.post(f"/api/v1/resumes/{pdf_id}/extract").status_code == 404
            assert (
                c.post("/api/v1/interviews/generate", json=_base_payload(pdf_id)).status_code
                == 404
            )
            assert (
                c.patch(
                    f"/api/v1/resumes/{pdf_id}/meta", json={"name": "Hacked"}
                ).status_code
                == 404
            )
            assert c.post(f"/api/v1/resumes/{pdf_id}/duplicate").status_code == 404
        finally:
            account_id.reset(other)
    finally:
        account_id.reset(tok)
