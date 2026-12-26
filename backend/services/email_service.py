"""Reusable transactional SMTP email service with responsive HTML templates."""

from __future__ import annotations

from dataclasses import dataclass
from email.message import EmailMessage
from email.utils import formataddr, parseaddr
import html
import logging
import os
from pathlib import Path
import secrets
import smtplib
import ssl
from typing import Optional

from dotenv import load_dotenv

from backend.core.config import ROOT_DIR, settings

logger = logging.getLogger(__name__)


def _parse_bool(value: Optional[str], default: bool = False) -> bool:
    if value is None:
        return default
    cleaned = value.strip().lower()
    if cleaned in {"1", "true", "yes", "on"}:
        return True
    if cleaned in {"0", "false", "no", "off", ""}:
        return False
    return default


@dataclass(frozen=True)
class SMTPConfig:
    host: str
    port: int
    username: str
    password: str
    from_email: str
    from_name: str
    use_ssl: bool
    use_starttls: bool
    frontend_url: str

    @property
    def configured(self) -> bool:
        return bool(self.host)

    @property
    def formatted_from(self) -> str:
        parsed_name, parsed_addr = parseaddr(self.from_email)
        address = parsed_addr or self.username or "noreply@localhost"
        display_name = self.from_name or parsed_name or settings.app_name
        return formataddr((display_name, address))

    @property
    def secure_frontend(self) -> bool:
        return self.frontend_url.startswith("https://")


def load_smtp_config(env_path: Optional[Path] = None) -> SMTPConfig:
    """Load SMTP settings from the project .env file without overriding explicit env vars."""
    load_dotenv(env_path or (ROOT_DIR / ".env"), override=False)

    host = os.getenv("SMTP_HOST", "").strip()
    port = int((os.getenv("SMTP_PORT") or "587").strip())
    username = os.getenv("SMTP_USERNAME", "").strip()
    password = os.getenv("SMTP_PASSWORD", "")
    # Gmail App Passwords are sometimes pasted with spaces; strip whitespace safely
    if host.lower() == "smtp.gmail.com" and password:
        password = password.replace(" ", "").strip()

    from_email = (os.getenv("SMTP_FROM_EMAIL") or username or "noreply@localhost").strip()
    from_name = (os.getenv("SMTP_FROM_NAME") or "CloudPilot").strip()
    frontend_url = (os.getenv("FRONTEND_URL") or settings.frontend_origin).strip().rstrip("/")

    explicit_ssl = _parse_bool(os.getenv("SMTP_USE_SSL"), default=(port == 465))
    starttls_env = os.getenv("SMTP_STARTTLS")
    tls_env = os.getenv("SMTP_USE_TLS")

    if explicit_ssl:
        use_ssl = True
        use_starttls = False
    else:
        use_ssl = False
        if starttls_env is not None:
            use_starttls = _parse_bool(starttls_env, default=True)
        elif tls_env is not None:
            use_starttls = _parse_bool(tls_env, default=True)
        else:
            use_starttls = port == 587

    return SMTPConfig(
        host=host,
        port=port,
        username=username,
        password=password,
        from_email=from_email,
        from_name=from_name,
        use_ssl=use_ssl,
        use_starttls=use_starttls,
        frontend_url=frontend_url,
    )


def _render_html_shell(
    *,
    brand_name: str,
    title: str,
    greeting: str,
    paragraphs: list[str],
    cta_label: Optional[str] = None,
    cta_url: Optional[str] = None,
    footer_note: str = "",
) -> str:
    safe_brand = html.escape(brand_name)
    safe_title = html.escape(title)
    safe_greeting = html.escape(greeting)
    body_html = "".join(
        f'<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#334155;">{html.escape(p)}</p>'
        for p in paragraphs
    )
    cta_html = ""
    if cta_label and cta_url:
        safe_label = html.escape(cta_label)
        safe_url = html.escape(cta_url, quote=True)
        cta_html = (
            f'<div style="margin:24px 0 20px;text-align:center;">'
            f'<a href="{safe_url}" style="display:inline-block;padding:13px 28px;border-radius:10px;'
            f'background:linear-gradient(135deg,#6C3BFF 0%,#8B5CF6 100%);color:#ffffff;'
            f'font-size:14px;font-weight:700;text-decoration:none;">{safe_label}</a></div>'
            f'<p style="margin:0 0 12px;font-size:12px;line-height:1.5;color:#64748b;word-break:break-all;">'
            f'If the button does not work, copy and paste this link into your browser:<br />'
            f'<a href="{safe_url}" style="color:#6C3BFF;text-decoration:none;">{safe_url}</a></p>'
        )
    safe_footer = html.escape(
        footer_note or f"This email was sent by {brand_name}. If you did not request this, you can safely ignore it."
    )
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>{safe_title}</title>
</head>
<body style="margin:0;padding:0;background-color:#F4F5FF;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F4F5FF;padding:28px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border-radius:18px;border:1px solid #e2e8f0;overflow:hidden;box-shadow:0 8px 30px rgba(11,16,38,0.06);">
          <tr>
            <td style="background:linear-gradient(135deg,#0B1026 0%,#2E1B76 60%,#6C3BFF 100%);padding:24px 28px;text-align:left;">
              <table role="presentation" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="padding-right:10px;vertical-align:middle;">
                    <span style="display:inline-block;width:28px;height:28px;border-radius:8px;background:rgba(255,255,255,0.16);text-align:center;line-height:28px;color:#29E6B2;font-weight:900;font-size:15px;">C</span>
                  </td>
                  <td style="vertical-align:middle;">
                    <span style="font-size:19px;font-weight:800;color:#ffffff;letter-spacing:-0.02em;">{safe_brand}</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 28px 20px;">
              <h1 style="margin:0 0 14px;font-size:22px;font-weight:800;color:#0B1026;line-height:1.3;">{safe_title}</h1>
              <p style="margin:0 0 14px;font-size:15px;font-weight:600;color:#0B1026;">{safe_greeting}</p>
              {body_html}
              {cta_html}
            </td>
          </tr>
          <tr>
            <td style="padding:16px 28px 24px;border-top:1px solid #f1f5f9;background-color:#fafbff;">
              <p style="margin:0;font-size:12px;line-height:1.5;color:#64748b;">{safe_footer}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def send_email(
    *,
    to_email: str,
    subject: str,
    text_body: str,
    html_body: str,
    config: Optional[SMTPConfig] = None,
    timeout: int = 15,
) -> dict:
    """Send a multipart plain-text + HTML email via configured SMTP or local dev-mail fallback."""
    cfg = config or load_smtp_config()
    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = cfg.formatted_from
    message["To"] = to_email
    message.set_content(text_body)
    message.add_alternative(html_body, subtype="html")

    if not cfg.configured:
        if cfg.secure_frontend:
            raise RuntimeError("SMTP_HOST is required for email delivery in production.")
        directory = settings.data_dir / "dev-mail"
        directory.mkdir(parents=True, exist_ok=True)
        out_path = directory / f"{secrets.token_hex(16)}.eml"
        out_path.write_bytes(message.as_bytes())
        logger.info("Saved dev email fallback (recipient=%s, subject=%s)", to_email, subject)
        return {"status": "dev_mail", "refused": {}}

    context = ssl.create_default_context()
    try:
        if cfg.use_ssl:
            with smtplib.SMTP_SSL(cfg.host, cfg.port, timeout=timeout, context=context) as smtp:
                smtp.ehlo()
                if cfg.username:
                    smtp.login(cfg.username, cfg.password)
                refused = smtp.send_message(message)
        else:
            with smtplib.SMTP(cfg.host, cfg.port, timeout=timeout) as smtp:
                smtp.ehlo()
                if cfg.use_starttls:
                    smtp.starttls(context=context)
                    smtp.ehlo()
                if cfg.username:
                    smtp.login(cfg.username, cfg.password)
                refused = smtp.send_message(message)
    except smtplib.SMTPAuthenticationError as exc:
        logger.error("SMTP authentication failed (host=%s port=%s code=%s)", cfg.host, cfg.port, exc.smtp_code)
        raise
    except smtplib.SMTPException as exc:
        logger.error("SMTP send failed (host=%s port=%s type=%s)", cfg.host, cfg.port, type(exc).__name__)
        raise

    if refused:
        logger.warning("SMTP accepted message with refused recipients=%s", list(refused.keys()))
    else:
        logger.info("SMTP accepted message (host=%s port=%s recipient=%s subject=%s)", cfg.host, cfg.port, to_email, subject)
    return {"status": "accepted", "refused": refused}


def send_verification_email(to_email: str, full_name: str, verify_url: str, resend: bool = False) -> dict:
    cfg = load_smtp_config()
    name = (full_name or "there").strip()
    title = f"Verify your {cfg.from_name} email" if not resend else f"Your new {cfg.from_name} verification link"
    subject = f"{cfg.from_name} - Verify your email address"
    paragraphs = [
        f"Welcome to {cfg.from_name}! Please confirm your email address to activate your account and start practicing.",
        "This verification link expires in 24 hours and can only be used once.",
    ]
    text_body = (
        f"Hi {name},\n\n"
        f"Please verify your {cfg.from_name} email address by opening the link below:\n"
        f"{verify_url}\n\n"
        f"This link expires in 24 hours and can only be used once."
    )
    html_body = _render_html_shell(
        brand_name=cfg.from_name,
        title=title,
        greeting=f"Hi {name},",
        paragraphs=paragraphs,
        cta_label="Verify Email Address",
        cta_url=verify_url,
    )
    return send_email(to_email=to_email, subject=subject, text_body=text_body, html_body=html_body, config=cfg)


def send_welcome_email(to_email: str, full_name: str) -> dict:
    cfg = load_smtp_config()
    name = (full_name or "there").strip()
    dashboard_url = f"{cfg.frontend_url}/dashboard"
    subject = f"Welcome to {cfg.from_name}!"
    paragraphs = [
        f"Your {cfg.from_name} account is now verified and ready to use.",
        "Jump into your dashboard to start real-time AI voice conversations, mock interviews, and personalized communication coaching.",
    ]
    text_body = (
        f"Hi {name},\n\n"
        f"Welcome to {cfg.from_name}! Your account is verified and ready.\n"
        f"Open your dashboard: {dashboard_url}\n"
    )
    html_body = _render_html_shell(
        brand_name=cfg.from_name,
        title=f"Welcome to {cfg.from_name}!",
        greeting=f"Hi {name},",
        paragraphs=paragraphs,
        cta_label="Open Dashboard",
        cta_url=dashboard_url,
    )
    return send_email(to_email=to_email, subject=subject, text_body=text_body, html_body=html_body, config=cfg)


def send_password_reset_email(to_email: str, full_name: str, reset_url: str) -> dict:
    cfg = load_smtp_config()
    name = (full_name or "there").strip()
    subject = f"{cfg.from_name} - Reset your password"
    paragraphs = [
        f"We received a request to reset the password for your {cfg.from_name} account.",
        "This link expires in 30 minutes and can only be used once. If you did not request a reset, no changes were made.",
    ]
    text_body = (
        f"Hi {name},\n\n"
        f"Reset your {cfg.from_name} password using the link below:\n"
        f"{reset_url}\n\n"
        f"This link expires in 30 minutes and can only be used once."
    )
    html_body = _render_html_shell(
        brand_name=cfg.from_name,
        title="Reset your password",
        greeting=f"Hi {name},",
        paragraphs=paragraphs,
        cta_label="Reset Password",
        cta_url=reset_url,
    )
    return send_email(to_email=to_email, subject=subject, text_body=text_body, html_body=html_body, config=cfg)


def send_password_changed_email(to_email: str, full_name: str) -> dict:
    cfg = load_smtp_config()
    name = (full_name or "there").strip()
    login_url = f"{cfg.frontend_url}/login"
    subject = f"{cfg.from_name} - Password updated"
    paragraphs = [
        f"Your {cfg.from_name} password was recently changed.",
        "For your security, all previous sessions were signed out. If you did not make this change, please reset your password immediately.",
    ]
    text_body = (
        f"Hi {name},\n\n"
        f"Your {cfg.from_name} password was recently updated and previous sessions were signed out.\n"
        f"Sign in: {login_url}\n"
    )
    html_body = _render_html_shell(
        brand_name=cfg.from_name,
        title="Your password was updated",
        greeting=f"Hi {name},",
        paragraphs=paragraphs,
        cta_label="Sign In",
        cta_url=login_url,
    )
    return send_email(to_email=to_email, subject=subject, text_body=text_body, html_body=html_body, config=cfg)
