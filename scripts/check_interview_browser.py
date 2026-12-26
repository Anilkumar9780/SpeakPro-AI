"""Live Edge acceptance test. Supply a PCM WAV with silence, a spoken answer and trailing silence.

Example: .venv/Scripts/python scripts/check_interview_browser.py answer.wav
Use 30 seconds of leading silence and at least 60 seconds of trailing silence.
The fake capture devices keep the desktop and physical microphone private.
"""

import json
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright


# Connect a meter in parallel. The application's own route to the destination stays intact.
METER = """
localStorage.setItem("interviewDiagnostics", "1");
window.levels = [];
window.contexts = [];
window.AudioContext = class extends AudioContext {
  constructor(...args) {
    super(...args);
    contexts.push(this);
  }
};
const original = AudioBufferSourceNode.prototype.connect;
AudioBufferSourceNode.prototype.connect = function(destination, ...args) {
  const result = original.call(this, destination, ...args);
  if (destination !== this.context.destination) return result;
  const meter = this.context.createAnalyser();
  original.call(this, meter);
  const values = new Float32Array(meter.fftSize);
  const entry = {peak: 0, ended: false};
  levels.push(entry);
  this.addEventListener('ended', () => { entry.ended = true; });
  const sample = () => {
    meter.getFloatTimeDomainData(values);
    entry.peak = Math.max(entry.peak, ...values);
    entry.state = meter.context.state;
    if (!entry.ended) requestAnimationFrame(sample);
  };
  sample();
  return result;
};
"""


def check(page, iid):
    start = time.monotonic()
    events = []
    errors = []

    def log(*args):
        print(round(time.monotonic() - start, 3), *args, flush=True)

    def received(frame):
        if isinstance(frame, bytes):
            log("binary", len(frame))
            return
        msg = json.loads(frame)
        event = msg.get("state", msg["type"])
        events.append(event)
        log(event, msg.get("text", msg.get("message", "")))
        if event == "error":
            errors.append(msg["message"])

    def socket_open(ws):
        if "/ws/interviews/" in ws.url:
            log(ws.url)
            ws.on("framereceived", received)
            ws.on("framesent", lambda data: log(data) if isinstance(data, str) else None)

    page.on("websocket", socket_open)
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("console", lambda msg: log(msg.text) if msg.type == "error" else None)
    page.on("response", lambda r: log(r.status, r.url) if "/api/" in r.url else None)
    page.on("framenavigated", lambda frame: log("navigation", frame.url))
    page.on("response", lambda r: log(r.request.resource_type, r.status, r.url, r.headers.get("content-type")) if "/ai-interview/" in r.url else None)
    page.add_init_script(METER)
    page.goto(f"http://127.0.0.1:3000/ai-interview/device-check?id={iid}")
    page.get_by_role("checkbox").check()
    page.get_by_text("Share Screen Now").click()
    page.get_by_text("Active (", exact=False).first.wait_for(timeout=10000)
    page.evaluate("window.deviceCheckDocument = true")
    page.get_by_text("Start Interview", exact=False).last.click()
    page.wait_for_url("**/session/*")
    page.wait_for_function("document.fullscreenElement || document.body.innerText.includes('Enter Fullscreen & Start Audio')")
    button = page.get_by_text("Enter Fullscreen & Start Audio")
    if button.is_visible():
        button.click()
    page.wait_for_function("!!document.fullscreenElement")
    log("fullscreen", page.evaluate("[!!document.fullscreenElement, !!window.deviceCheckDocument, contexts.map(c => c.state)]"))
    assert page.evaluate("!!window.deviceCheckDocument"), "Navigation replaced the device-check document"
    checked_opening = False
    for _ in range(120):
        page.wait_for_timeout(1000)
        body = page.locator("body").inner_text()
        assert not errors, errors
        if not checked_opening and events.count("WAITING_FOR_CANDIDATE") == 1 and "CANDIDATE_SPEAKING" not in events:
            assert "Question 1 of 12" in body and "30:00" not in body
            assert "Hello Anil" in body and "Shared" in body, body
            if page.locator("details").count():
                diagnostics = page.locator("details").last.text_content()
                log("diagnostics", diagnostics)
                assert "Candidate listening PASS" in diagnostics
            checked_opening = True
        if events.count("WAITING_FOR_CANDIDATE") == 2:
            assert checked_opening and "Question 2 of 12" in body
            assert events.count("GENERATING_NEXT_QUESTION") == 1
            assert events.index("ai_complete") < events.index("WAITING_FOR_CANDIDATE") < events.index("CANDIDATE_SPEAKING")
            levels = page.evaluate("window.levels")
            log("playback", levels)
            assert len(levels) == events.count("ai_audio_chunk") >= 3
            assert all(v["ended"] and v["peak"] > 0 and v["state"] == "running" for v in levels)
            return
    raise AssertionError(events)


def main():
    wav = Path(sys.argv[1]).resolve(strict=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="msedge", args=[
            "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream",
            f"--use-file-for-fake-audio-capture={wav}",
        ])
        page = browser.new_page()
        base = "http://127.0.0.1:8000/api/v1/interviews"
        api = pw.request.new_context()
        iid = api.post(base, data={
            "candidate_name": "Anil Kumar", "target_role": "Frontend Developer (React / Next.js)",
            "interview_type": "HR Interview", "duration_minutes": 30,
        }).json()["id"]
        try:
            check(page, iid)
            turns = api.get(f"{base}/{iid}").json()["turns"]
            assert turns[0]["answer_text"] and "?" in turns[1]["question_text"]
            print(turns[0]["answer_text"], turns[1]["question_text"])
        finally:
            browser.close()
            api.delete(f"{base}/{iid}")


if __name__ == "__main__":
    main()
