"""Run with python -m backend.scripts.check_studio against the Docker UI on localhost port 3022 and local AI services."""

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

    import threading
    import time

    import uvicorn
    from playwright.sync_api import sync_playwright

    server = uvicorn.Server(uvicorn.Config(app, port=8022, log_level="warning"))
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    for _ in range(100):
        if server.started:
            break
        time.sleep(0.1)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            channel="msedge",
            args=[
                "--use-fake-device-for-media-stream",
                "--use-fake-ui-for-media-stream",
            ],
        )
        page = browser.new_page()
        page.context.add_cookies(
            [
                dict(name=k, value=v, url="http://localhost:3022", httpOnly=True)
                for k, v in c.cookies.items()
            ]
        )
        page.route(
            re.compile(r"^http://(?:localhost|127[.]0[.]0[.]1):8000/"),
            lambda r: r.continue_(
                url=r.request.url.replace(":8000", ":8022").replace(
                    "127.0.0.1", "localhost"
                )
            ),
        )

        from backend.tests.test_studio import document

        try:
            page.on(
                "response",
                lambda r: print(r.status, r.url[:90]) if r.status >= 400 else None,
            )
            page.on("pageerror", lambda e: print("PAGE ERROR", str(e)[:160]))
            page.goto("http://localhost:3022/ai-interview")
            page.get_by_role("button", name="Upload Resume").wait_for()
            Path("studio-evidence").mkdir(exist_ok=True)
            page.screenshot(path="studio-evidence/after.png", full_page=True)
            page.get_by_role("button", name="Upload Resume").click()
            page.locator("input[type=file]").set_input_files(
                dict(
                    name="cv.docx",
                    mimeType="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                    buffer=document(),
                )
            )
            page.get_by_text("Analysis completed", exact=True).first.wait_for(
                timeout=95000
            )
            page.get_by_role("button", name="Confirm information").click()
            page.get_by_role("button", name="Confirmed", exact=True).wait_for()
            page.get_by_role("button", name="Accept suggestion").first.click()
            assert (
                page.get_by_label("Improved version").input_value()
                != page.get_by_label("Original text").input_value()
            )
            page.get_by_role("button", name="Undo").click()
            assert (
                page.get_by_label("Improved version").input_value()
                == page.get_by_label("Original text").input_value()
            )
            print("ACCEPT UNDO PASS")
            page.screenshot(path="studio-evidence/review.png", full_page=True)
            page.get_by_text("See how an ATS may read your resume.").click()
            assert "Sara Singh" in page.locator("pre").first.inner_text()
            print("BROWSER PASS")
            path = "/api/v1/resumes/1"
            data = c.get(path).json()
            print(
                "ATS",
                data["ats"]["score"],
                "suggestions",
                len(data["suggestions"]),
                data["explanation"][:100],
            )
            improved = data["text"]
            if data["suggestions"]:
                s = data["suggestions"][0]
                improved = improved.replace(s["original"], s["suggested"], 1)
            assert (
                c.post(path + "/versions", json={"text": improved}).status_code == 200
            )
            assert c.get(path).json()["text"] == data["text"]
            matched = c.post(
                path + "/job-match", json={"required": "Python, React.js"}
            ).json()
            assert matched["score"] == 100
            assert c.get(path + "/ats-report").json() == data["ats"]
            for fmt in ("pdf", "docx"):
                assert len(c.post(path + "/export?format=" + fmt).content) > 300
            res = c.post(
                "/api/v1/interviews/generate",
                json=dict(
                    resume_id=1,
                    job={"role": "Team Lead", "required": "Python, Docker"},
                    name="Sara",
                    interview_type="HR Interview",
                    difficulty="Senior",
                    duration_minutes=10,
                ),
            )
            res.raise_for_status()
            iid = res.json()["id"]
            url = "/api/v1/interviews/" + str(iid)
            from backend.services.studio import export

            pdf = export(data["text"], "pdf")
            pdfid = c.post(
                "/api/v1/resumes/upload", files={"file": ("second.pdf", pdf)}
            ).json()["id"]
            assert pdfid != 1
            pdfpath = "/api/v1/resumes/" + str(pdfid)
            import httpx

            # Keep local inference on the same ASGI loop as the browser session.
            response = httpx.post(
                "http://127.0.0.1:8022" + pdfpath + "/analyze",
                json={},
                headers={
                    "origin": "http://localhost:3022",
                    "cookie": "; ".join(k + "=" + v for k, v in c.cookies.items()),
                },
                timeout=95,
            )
            assert '"done": true' in response.text
            assert "Sara Singh" in c.get(pdfpath).json()["text"]
            print("PDF PASS")
            page.get_by_role("button", name="Job Match", exact=True).click()
            page.get_by_label("Job description", exact=True).fill(
                "Required: Python and React.js. Preferred: Docker."
            )
            page.get_by_role("button", name="Analyze against role").click()
            page.get_by_text("Requirement evidence", exact=False).first.wait_for(
                timeout=80000
            )
            page.screenshot(path="studio-evidence/match.png", full_page=True)
            print("MATCH PASS")
            page.add_init_script("""window.WebSocket=class extends WebSocket{constructor(url,...opts){super(String(url).replace(':8000',':8022'),...opts)}};
            if(navigator.mediaDevices){const original=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
            navigator.mediaDevices.getUserMedia=async c=>{const stream=await original(c);if(stream.getAudioTracks().length)window.mic=stream.getAudioTracks()[0];return stream};}""")
            page.goto("http://localhost:3022/ai-interview/device-check?id=" + str(iid))
            page.get_by_text("Interviewer ready", exact=True).wait_for(timeout=98000)
            page.screenshot(path="studio-evidence/devices.png", full_page=True)
            page.get_by_role("button", name="Enter Fullscreen", exact=False).click()
            page.wait_for_function(
                "performance.getEntriesByName('studio-question-playback').length>0",
                timeout=40000,
            )
            print(
                "Browser startup ms",
                page.evaluate(
                    "performance.getEntriesByName('studio-question-playback')[0].duration"
                ),
            )
            page.wait_for_timeout(2600)
            print(
                "VIDEO",
                page.locator("video").first.evaluate(
                    "v=>[v.readyState,v.videoWidth,v.currentTime]"
                ),
            )
            page.screenshot(path="studio-evidence/room.png", full_page=True)
            page.evaluate("window.mic.dispatchEvent(new Event('ended'))")
            page.get_by_text("Microphone disconnected.", exact=False).wait_for(
                timeout=5000
            )
            page.goto("about:blank")
            print("DEVICE PASS")
            c.post(url + "/start").raise_for_status()
            with c.websocket_connect("/ws/interviews/" + str(iid)) as ws:
                progress = {}

                def hear():
                    while True:
                        msg = ws.receive_json()
                        if msg.get("progress"):
                            progress.update(msg["progress"])
                        if msg["type"] == "resume_question":
                            ws.send_json({"type": "repeat_question"})
                        if msg["type"] == "error":
                            raise RuntimeError(msg["message"])
                        if msg["type"] == "ai_complete":
                            ws.send_json(
                                {
                                    "type": "ai_playback_ended",
                                    "generation_id": msg["generation_id"],
                                }
                            )
                            msg["progress"] = progress.copy()
                            print(
                                msg["question_text"][:160],
                                msg["progress"]["core_questions_asked"],
                            )
                            return msg

                assert hear()["progress"]["core_questions_asked"] == 0
                ws.send_json(
                    {
                        "type": "text_turn",
                        "text": "I led a small team at South and organized a weekly planning meeting to resolve scheduling conflicts.",
                    }
                )
                assert hear()["progress"]["core_questions_asked"] == 1
            with c.websocket_connect("/ws/interviews/" + str(iid)) as ws:
                assert ws.receive_json()["progress"]["core_questions_asked"] == 1
            result = c.post(url + "/complete?elapsed_seconds=30")
            result.raise_for_status()
            report = result.json()["report"]
            print("REPORT", report["overall_score"], report["rubric"])
            assert report["rubric"]["technical_knowledge"] is None
            assert report["overall_score"] is not None
            page.goto("http://localhost:3022/ai-interview/result/" + str(iid))
            page.get_by_role("button", name="Question Breakdown").wait_for()
            page.screenshot(path="studio-evidence/report.png", full_page=True)
            assert c.get(url + "/report.pdf").content.startswith(b"%PDF")
            assert c.get("/api/v1/interviews/analytics").json()[0]["seconds"] == 30
            assert (
                c.get(url + "/evaluation").json()["report"]["overall_score"]
                == report["overall_score"]
            )
            assert c.post(url + "/retry?weak=true").status_code == 200
            assert c.delete(path).is_success
            assert c.get(path).status_code == 404
            page.goto("http://localhost:3022/ai-interview?tab=4")
            page.get_by_role("button", name="Retry same interview").first.wait_for()
            page.screenshot(path="studio-evidence/history.png", full_page=True)
            print("STUDIO PASS")
        finally:
            browser.close()
            server.should_exit = True
            thread.join(5)
