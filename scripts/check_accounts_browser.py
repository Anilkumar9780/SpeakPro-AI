"""Exercise registration and password login against a running local app."""
from email import policy
from email.parser import BytesParser
from pathlib import Path
from time import monotonic, sleep
from uuid import uuid4

from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:3000"
EMAIL = f"browser-{uuid4().hex[:10]}@example.com"
PASSWORD = uuid4().hex


def verify_link():
    deadline = monotonic() + 10
    while monotonic() < deadline:
        for path in Path("data/dev-mail").glob("*.eml"):
            mail = BytesParser(policy=policy.default).parsebytes(path.read_bytes())
            if str(mail["To"]) == EMAIL:
                return mail.get_content().strip()
        sleep(0.25)
    raise AssertionError("No verification message in the local mail catcher")


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="msedge")
    page = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    page.goto(f"{BASE}/dashboard")
    page.wait_for_url("**/login?next=*")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.get_by_role("link", name="Create account").click()
    page.get_by_label("Full name").fill("Anil Browser Test")
    page.get_by_label("Email address").fill(EMAIL)
    page.get_by_label("New password").fill(PASSWORD)
    page.get_by_label("Confirm password").fill(PASSWORD)
    page.get_by_role("checkbox").check()
    page.get_by_role("button", name="Create Account").click()
    page.get_by_role("status").get_by_text("check your email", exact=False).wait_for()
    page.goto(verify_link().replace("localhost", "127.0.0.1"))
    page.get_by_role("button", name="Verify email").click()
    page.wait_for_url("**/dashboard")
    page.get_by_text("Anil!", exact=True).wait_for()
    page.evaluate("""async () => {
      const response = await fetch("http://127.0.0.1:8000/api/v1/auth/logout", {
        method: "POST", credentials: "include"
      });
      if (!response.ok) throw new Error("Logout failed");
    }""")
    page.goto(f"{BASE}/profile")
    page.wait_for_url("**/login?next=*")
    page.get_by_label("Email address").fill(EMAIL)
    page.get_by_label("Password", exact=True).fill(PASSWORD)
    page.get_by_role("checkbox", name="Remember me").check()
    page.get_by_role("button", name="Sign In").click()
    page.wait_for_url("**/profile")
    assert page.get_by_label("Full name").input_value() == "Anil Browser Test"
    cookie = next(cookie for cookie in page.context.cookies() if cookie["name"] == "flexspeak_session")
    assert cookie["httpOnly"] and cookie["expires"] > 0
    assert page.evaluate("""() => new Promise((resolve, reject) => {
      const socket = new WebSocket("ws://127.0.0.1:8000/ws/voice");
      socket.onerror = () => reject(new Error("Voice WebSocket failed"));
      socket.onmessage = ({data}) => {
        if (typeof data === "string" && JSON.parse(data).type === "ready") {
          socket.close();
          resolve(true);
        }
      };
    })""")
    print("PASS authenticated voice WebSocket, registration, mail link, verification, mobile layout, password login, logout and return to profile")
    browser.close()
