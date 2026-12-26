"""Playwright browser end-to-end test for the FlexSpeak AI Voice Call page."""

from __future__ import annotations

import os
import pytest

EDGE_PATH = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"


@pytest.mark.skipif(not os.path.exists(EDGE_PATH), reason="Microsoft Edge not installed")
def test_browser_voice_call_ui_and_live_websocket() -> None:
    from playwright.sync_api import sync_playwright

    console_errors: list[str] = []
    page_errors: list[str] = []

    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=EDGE_PATH,
            headless=True,
            args=[
                "--use-fake-ui-for-media-stream",
                "--use-fake-device-for-media-stream",
            ],
        )
        context = browser.new_context(permissions=["microphone"])
        page = context.new_page()
        page.on("console", lambda msg: console_errors.append(msg.text) if (msg.type == "error" and "favicon" not in msg.text.lower()) else None)
        page.on("response", lambda res: console_errors.append(f"HTTP {res.status}: {res.url}") if (res.status >= 400 and "favicon" not in res.url) else None)
        page.on("pageerror", lambda err: page_errors.append(str(err)))

        page.goto("http://127.0.0.1:3000/voice", wait_until="networkidle")
        assert "AI Voice Coach (Alex)" in page.content()

        # Click Start Voice Call
        page.get_by_role("button", name="Start Voice Call").click()

        try:
            page.wait_for_selector("text=Hey! How was your day?", timeout=12000)
        except Exception:
            print("CONSOLE_ERRORS:", console_errors)
            print("PAGE_ERRORS:", page_errors)
            print("PAGE_TEXT:", page.inner_text("main")[:600])
            raise

        # Verify Connected badge and End Call button
        assert page.get_by_role("button", name="End Call").is_visible()

        # Send a text turn during active call and wait for Alex reply
        inp = page.get_by_placeholder("Type a message during call...")
        inp.fill("I am working on a React project.")
        page.get_by_label("Send message").click()
        page.wait_for_timeout(4500)

        # End call cleanly
        page.get_by_role("button", name="End Call").click()
        assert page.get_by_role("button", name="Start Voice Call").is_visible()

        browser.close()

    assert page_errors == [], f"Uncaught page errors: {page_errors}"
    assert console_errors == [], f"Browser console errors: {console_errors}"
