"""Real local voice integration test with generated speech and an isolated account."""

import os
import secrets
import tempfile
from email import policy
from email.parser import BytesParser
from pathlib import Path

root = Path(tempfile.mkdtemp())
os.environ.update(
    DATA_DIR=str(root),
    DATABASE_URL="sqlite:///" + (root / "db.sqlite").as_posix(),
    SMTP_HOST="",
    PUBLIC_SIGNUP_ENABLED="true",
    FRONTEND_URL="http://localhost:3022",
)
from fastapi.testclient import TestClient

from backend.main import app

with TestClient(app, headers={"origin": "http://localhost:3022"}) as c:
    c.post(
        "/api/v1/auth/register",
        json=dict(
            full_name="Studio Test",
            email="studio@example.com",
            password=secrets.token_hex(15),
            accept_terms=True,
        ),
    ).raise_for_status()
    mail = BytesParser(policy=policy.default).parsebytes(
        next((root / "dev-mail").glob("*.eml")).read_bytes()
    )
    import re

    token = re.search(
        r"token=([\w-]+)", mail.get_body(preferencelist=("plain",)).get_content()
    )[1]
    c.post("/api/v1/auth/verify-email", json={"token": token}).raise_for_status()

    import time

    from backend.tests.test_studio import document

    url = "/api/v1/resumes"
    rid = c.post(url + "/upload", files={"file": ("cv.docx", document())}).json()["id"]
    path = url + "/" + str(rid)
    job = dict(
        role="Team Lead",
        description="Required: Python and React.js. Preferred: Docker. Responsibilities: Organize project delivery.",
    )
    start = time.monotonic()
    print(c.post(path + "/analyze", json=job).text[-100:])
    print("analysis", time.monotonic() - start)
    d = c.get(path).json()
    c.patch(path, json=d["profile"]).raise_for_status()
    r = c.post(
        "/api/v1/interviews/generate",
        json=dict(
            resume_id=rid,
            job=job,
            interview_type="Managerial Interview",
            name="Sara",
            difficulty="Senior",
            duration_minutes=10,
        ),
    )
    r.raise_for_status()
    iid = str(r.json()["id"])
    path = "/api/v1/interviews/" + iid
    print("prep", c.post(path + "/prepare").json())
    c.post(path + "/start").raise_for_status()
    answers = [
        "I led a small team at South and helped coordinate project delivery.",
        "I chose weekly planning meetings because the teams had different priorities.",
        "We reviewed delayed items together and agreed which work could move to the next release.",
        "I would start by talking with each team lead and checking dependencies.",
        "I handled a conflict over testing time by asking both groups to agree on a smaller scope.",
        "I learned to communicate risks early and I would share them before the planning meeting.",
    ]
    from backend.tests.test_ai_interview_turns import _tts_pcm16

    voice = [
        _tts_pcm16("We organized a planning meeting because"),
        _tts_pcm16("the team was missing deadlines. That is my answer."),
    ]
    with c.websocket_connect("/ws/interviews/" + iid) as ws:
        sent = 0
        start = time.monotonic()
        seen = set()
        while True:
            m = ws.receive_json()
            if m["type"] == "state_change":
                print(m["state"])
            if m["type"] == "error":
                raise RuntimeError(m["message"])
            if m["type"] == "ai_audio_chunk":
                assert m["audio_chunk_id"] not in seen
                seen.add(m["audio_chunk_id"])
                if m["seq"] == 0:
                    print("audio", round(time.monotonic() - start, 2))
            if m["type"] == "plan_complete":
                print("progress", m["progress"]["progress_percent"])
                break
            if m["type"] == "ai_complete":
                print("question", m["question_text"])
                ws.send_json(
                    dict(type="ai_playback_ended", generation_id=m["generation_id"])
                )
                start = time.monotonic()
                if sent == 0:
                    for pcm, pause in zip(voice, [1.9, 5]):
                        pcm = pcm + bytes(int(32000 * pause))
                        for k in range(0, len(pcm) - 639, 640):
                            ws.send_bytes(pcm[k : k + 640])
                else:
                    ws.send_json(dict(type="text_turn", text=answers[sent]))
                sent += 1
    start = time.monotonic()
    transcript = c.get(path).json()["turns"][0]["answer_text"]
    print("recorded", transcript)
    assert "planning" in transcript.lower() and "deadlines" in transcript.lower()
    assert sent == 6
    report = c.post(path + "/complete").json()["report"]
    print(
        "evaluation",
        time.monotonic() - start,
        report["note"],
        report["overall_score"],
        len(report["improvement_plan"]),
    )
    print(
        "retry",
        c.post(
            path + "/retry?question=" + str(report["questions"][0]["id"])
        ).status_code,
    )
    print("report", len(c.get(path + "/report.pdf").content))
