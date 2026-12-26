"""Playwright responsive verification for the public FlexSpeak AI homepage across 8 widths."""

from __future__ import annotations

from pathlib import Path
from playwright.sync_api import sync_playwright

EDGE_PATH = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
WIDTHS = [320, 375, 390, 768, 1024, 1280, 1440, 1920]
SHOT_DIR = Path(r"C:\Users\anilk\.gemini\antigravity\brain\61ee3299-aa80-41f6-9fd0-3c3dda98e1f2\scratch")


def test_homepage_responsive_all_widths_and_interactions() -> None:
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    console_errors: list[str] = []
    page_errors: list[str] = []

    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=EDGE_PATH, headless=True)
        context = browser.new_context(viewport={"width": 1440, "height": 900})
        page = context.new_page()
        page.on(
            "console",
            lambda m: console_errors.append(m.text)
            if (m.type == "error" and "favicon" not in m.text.lower())
            else None,
        )
        page.on("pageerror", lambda err: page_errors.append(str(err)))

        page.goto("http://127.0.0.1:3000/", wait_until="networkidle")
        body_text = page.inner_text("body")
        assert "Speak confidently." in body_text
        # App sidebar must NOT appear on public homepage
        assert page.locator("aside").count() == 0

        for w in WIDTHS:
            page.set_viewport_size({"width": w, "height": 900})
            page.wait_for_timeout(150)
            overflow = page.evaluate(
                "() => document.documentElement.scrollWidth > window.innerWidth + 2"
            )
            assert not overflow, f"Horizontal overflow detected at width {w}px"
            if w == 1440:
                page.screenshot(path=str(SHOT_DIR / "homepage_desktop_1440.png"), full_page=False)
            elif w == 390:
                page.screenshot(path=str(SHOT_DIR / "homepage_mobile_390.png"), full_page=False)

        # Test interactive pricing toggle & FAQ accordion
        page.set_viewport_size({"width": 1280, "height": 900})
        page.get_by_role("button", name="Yearly (Save 20%)").click()
        assert "₹319" in page.inner_text("body")
        page.get_by_role("button", name="How does the AI voice coach work?").click()
        assert "Silero VAD" in page.inner_text("body")

        browser.close()

    assert console_errors == [], f"Console errors: {console_errors}"
    assert page_errors == [], f"Page errors: {page_errors}"
