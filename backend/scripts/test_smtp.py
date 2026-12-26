r"""Standalone SMTP connectivity, authentication, and real test-email script.

Usage:
    .\.venv\Scripts\python.exe backend\scripts\test_smtp.py
"""

from __future__ import annotations

import logging
import smtplib
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from backend.services.email_service import _render_html_shell, load_smtp_config, send_email  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")


def main() -> int:
    cfg = load_smtp_config()
    print(f"SMTP_HOST={cfg.host or '(empty)'}")
    print(f"SMTP_PORT={cfg.port}")
    print(f"SMTP_USE_SSL={cfg.use_ssl}")
    print(f"SMTP_STARTTLS={cfg.use_starttls}")
    print(f"SMTP_FROM={cfg.formatted_from}")
    print(f"SMTP_USERNAME={cfg.username or '(empty)'}")
    print(f"SMTP_PASSWORD={'<configured>' if cfg.password else '<missing>'}")
    print(f"FRONTEND_URL={cfg.frontend_url}")

    if not cfg.configured:
        print("ERROR: SMTP_HOST is not configured in .env")
        return 1
    if not cfg.username or not cfg.password:
        print("ERROR: SMTP_USERNAME or SMTP_PASSWORD is missing in .env")
        return 1

    subject = f"{cfg.from_name} - SMTP Test Successful"
    text_body = (
        f"Congratulations! Your {cfg.from_name} email service is configured and working successfully."
    )
    html_body = _render_html_shell(
        brand_name=cfg.from_name,
        title="SMTP Test Successful",
        greeting="Hello,",
        paragraphs=[
            f"Congratulations! Your {cfg.from_name} email service is configured and working successfully.",
            "This test confirms SMTP connection, STARTTLS negotiation, authentication, and message submission.",
        ],
        cta_label="Open Dashboard",
        cta_url=f"{cfg.frontend_url}/dashboard",
    )

    try:
        result = send_email(
            to_email=cfg.username,
            subject=subject,
            text_body=text_body,
            html_body=html_body,
            config=cfg,
        )
        print(f"RESULT={result}")
        if result["status"] == "accepted" and not result["refused"]:
            print("SUCCESS: SMTP server accepted the test email message (check inbox/spam to confirm delivery).")
            return 0
        print("WARNING: Message submitted with refused recipients or dev_mail fallback.")
        return 2
    except smtplib.SMTPAuthenticationError as exc:
        print(f"AUTH_ERROR: SMTP authentication failed (code={exc.smtp_code}). Check your Google App Password.")
        return 3
    except Exception as exc:
        print(f"SEND_ERROR: {type(exc).__name__}: {exc}")
        return 4


if __name__ == "__main__":
    raise SystemExit(main())
