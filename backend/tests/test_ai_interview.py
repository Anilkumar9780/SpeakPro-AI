"""Automated tests for the AI Interview module (REST, DOCX/PDF extraction, WebSocket, coding sandbox, report)."""

from __future__ import annotations

import io
import zipfile
from fastapi.testclient import TestClient

from backend.main import app


def _make_sample_docx(text: str) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        xml = (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
            f"<w:body><w:p><w:r><w:t>{text}</w:t></w:r></w:p></w:body></w:document>"
        )
        zf.writestr("word/document.xml", xml)
    return buf.getvalue()


def test_ai_interview_lifecycle_docx_ws_coding_and_report() -> None:
    with TestClient(app) as c:
        # 1. Candidate registration
        res = c.post(
            "/api/v1/interviews",
            json={
                "candidate_name": "Anil Kumar",
                "interview_type": "Full Stack Interview",
                "target_role": "Senior Full Stack Developer",
                "years_experience": 4.0,
                "current_designation": "Software Engineer",
                "primary_skills": ["React.js", "Next.js", "Node.js", "MongoDB", "Redis"],
                "difficulty": "Senior",
                "duration_minutes": 30,
                "focus_mode": "strict",
            },
        )
        assert res.status_code == 200
        interview = res.json()
        iid = interview["id"]
        assert interview["interview_plan"]["total_core_questions"] == 12
        assert len(interview["interview_plan"]["sections"]) == 6

        # 2. Invalid CV handling
        bad = c.post(
            "/api/v1/interviews/resume",
            data={"interview_id": str(iid)},
            files={"resume_file": ("bad.txt", b"hello", "text/plain")},
        )
        assert bad.status_code == 400

        # 3. Valid DOCX upload & extraction
        docx_bytes = _make_sample_docx(
            "Anil Kumar Senior Full Stack Developer React.js Next.js Node.js Redis MongoDB Ticketing Project"
        )
        ok_cv = c.post(
            "/api/v1/interviews/resume",
            data={"interview_id": str(iid), "job_description": "Looking for React and Node.js"},
            files={"resume_file": ("anil_cv.docx", docx_bytes, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
        )
        assert ok_cv.status_code == 200
        assert "personalized interview" in ok_cv.json()["message"].lower()

        # 4. Start, pause, resume & focus events
        assert c.post(f"/api/v1/interviews/{iid}/start").status_code == 200
        assert c.post(f"/api/v1/interviews/{iid}/pause").status_code == 200
        assert c.post(f"/api/v1/interviews/{iid}/resume").status_code == 200
        ev = c.post(
            f"/api/v1/interviews/{iid}/events",
            json={"event_type": "fullscreen_exit", "detail": "test", "counts_as_interruption": True},
        )
        assert ev.status_code == 200
        assert ev.json()["focus_interruptions"] == 1

        # 5. Live WebSocket interview turn
        with c.websocket_connect(f"/ws/interviews/{iid}") as ws:
            ready = ws.receive_json()
            assert ready["type"] == "ready"
            got_open = False
            for _ in range(250):
                m = ws.receive_json()
                if m["type"] == "ai_complete":
                    got_open = True
                    assert len(m["question_text"]) > 5
                    break
            assert got_open

            ws.send_json({"type": "text_turn", "text": "I built a ticketing app with React, Node.js, Redis, and MongoDB."})
            got_followup = False
            for _ in range(250):
                m = ws.receive_json()
                if m["type"] == "ai_complete":
                    got_followup = True
                    assert m["progress"]["core_questions_asked"] >= 1
                    break
            assert got_followup

        # 6. Coding challenge & Python sandbox
        ch = c.post(f"/api/v1/interviews/{iid}/coding/generate?language=python")
        assert ch.status_code == 200
        sub = c.post(
            f"/api/v1/interviews/{iid}/coding/submit",
            json={"language": "python", "code": "def solve(s):\n    return 0\n"},
        )
        assert sub.status_code == 200
        assert sub.json()["result"]["execution"]["executed"] is True

        # 7. Complete & Report & History & Delete
        comp = c.post(f"/api/v1/interviews/{iid}/complete")
        assert comp.status_code == 200
        rep = comp.json()["report"]
        assert rep["is_practice_estimate"] is True
        assert len(rep["questions"]) >= 1

        hist = c.get("/api/v1/interviews/history")
        assert hist.status_code == 200
        assert any(i["id"] == iid for i in hist.json()["interviews"])

        assert c.delete(f"/api/v1/interviews/{iid}").status_code == 200
