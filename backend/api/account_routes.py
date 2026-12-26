"""Cookie authentication and account lifecycle."""
import hashlib
import hmac
import logging
import os
import secrets
import smtplib
import ssl
from datetime import datetime, timedelta, timezone
from urllib.parse import quote, urlencode

from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import RedirectResponse
from google.auth.transport.requests import Request as GoogleRequest
from google.oauth2.id_token import verify_oauth2_token
import httpx
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError

from backend.core.config import ROOT_DIR, settings
from dotenv import load_dotenv
from backend.core.security import SlidingWindowRateLimiter
from backend.database.accounts import identities, resets, sessions, subscriptions, users, verifications
from backend.database.db import AccountDirectorySession
from backend.services.email_service import (
    send_password_changed_email,
    send_password_reset_email,
    send_verification_email,
    send_welcome_email,
)

load_dotenv(ROOT_DIR / ".env")
logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1")
COOKIE = "flexspeak_session"
FRONTEND = os.getenv("FRONTEND_URL", settings.frontend_origin).rstrip("/")
BACKEND = os.getenv("BACKEND_URL", "http://127.0.0.1:8000").rstrip("/")
SECURE = FRONTEND.startswith("https://")
ORIGINS = {FRONTEND} if SECURE else {FRONTEND, "http://localhost:3000", "http://127.0.0.1:3000"}
hasher = PasswordHasher()
dummy = hasher.hash(secrets.token_urlsafe(32))
limiter = SlidingWindowRateLimiter(10, 300)

def now():
    return datetime.now(timezone.utc).replace(tzinfo=None)

def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()

def database():
    with AccountDirectorySession() as db:
        yield db

def account(db, cookie):
    if not cookie:
        return None
    return db.execute(select(users).join(sessions, users.c.id == sessions.c.user_id).where(
        sessions.c.session_token_hash == digest(cookie), sessions.c.revoked_at.is_(None),
        sessions.c.expires_at > now(), users.c.account_status == "active",
        users.c.email_verified.is_(True))).mappings().first()

def required(request: Request, db=Depends(database)):
    user = account(db, request.cookies.get(COOKIE))
    if not user:
        raise HTTPException(401, "Sign in to continue.")
    return user

def public(user):
    return {key: user[key] for key in ("id", "email", "full_name", "profile_image", "email_verified")}

def password_matches(password, encoded):
    try:
        return hasher.verify(encoded or dummy, password) and bool(encoded)
    except VerificationError:
        return False

def issue_session(db, response, user_id, remember=False, previous=None):
    token = secrets.token_urlsafe(32)
    timestamp = now()
    seconds = (30 if remember else 1) * 86400
    if previous:
        db.execute(update(sessions).where(sessions.c.session_token_hash == digest(previous)).values(revoked_at=timestamp))
    db.execute(sessions.insert().values(user_id=user_id, session_token_hash=digest(token),
        created_at=timestamp, expires_at=timestamp + timedelta(seconds=seconds)))
    db.execute(update(users).where(users.c.id == user_id).values(last_login_at=timestamp))
    db.commit()
    response.set_cookie(COOKIE, token, httponly=True, secure=SECURE, samesite="lax",
                        max_age=seconds if remember else None)

class Email(BaseModel):
    email: EmailStr

class Login(Email):
    password: str = Field(min_length=1, max_length=128)
    remember: bool = False

class Profile(BaseModel):
    full_name: str = Field(min_length=1, max_length=120, pattern=r"\S")

class Register(Email, Profile):
    password: str = Field(min_length=12, max_length=128)
    accept_terms: bool

class Token(BaseModel):
    token: str = Field(min_length=20, max_length=128)

class Reset(Token):
    password: str = Field(min_length=12, max_length=128)

class Change(BaseModel):
    current_password: str = Field(max_length=128)
    password: str = Field(min_length=12, max_length=128)

def find_email(db, email):
    return db.execute(select(users).where(users.c.email == email.lower())).mappings().first()

def throttle(request, action):
    limiter.check(f"{action}:{request.client.host if request.client else 'unknown'}")

def send_link(db, user, table, path, minutes, resend=False):
    token = secrets.token_urlsafe(32)
    db.execute(table.insert().values(user_id=user["id"], token_hash=digest(token),
                                    expires_at=now() + timedelta(minutes=minutes)))
    db.commit()
    kind = "verification" if table is verifications else "password_reset"
    logger.info("auth_email: stage=token_persisted kind=%s user_id=%s expires_min=%s", kind, user["id"], minutes)
    action_url = f"{FRONTEND}/{path}#token={token}"
    full_name = user.get("full_name") or user["email"]
    if table is verifications:
        result = send_verification_email(user["email"], full_name, action_url, resend=resend)
    else:
        result = send_password_reset_email(user["email"], full_name, action_url)
    logger.info("auth_email: stage=smtp_done kind=%s user_id=%s status=%s", kind, user["id"], result.get("status"))

def deliver(db, user, table, path, minutes, resend=False):
    try:
        send_link(db, user, table, path, minutes, resend=resend)
    except (OSError, RuntimeError, smtplib.SMTPException) as exc:
        logger.error("auth_email: stage=failed user_id=%s error_type=%s", user.get("id"), type(exc).__name__)

def deliver_notice(fn, *args):
    try:
        result = fn(*args)
        logger.info("auth_email: stage=notice_sent template=%s status=%s", fn.__name__, result.get("status"))
    except (OSError, RuntimeError, smtplib.SMTPException) as exc:
        logger.error("auth_email: stage=notice_failed template=%s error_type=%s", fn.__name__, type(exc).__name__)

def consume(db, table, token):
    user_id = db.execute(update(table).where(table.c.token_hash == digest(token),
        table.c.used_at.is_(None), table.c.expires_at > now()).values(used_at=now())
        .returning(table.c.user_id)).scalar_one_or_none()
    if user_id is None:
        raise HTTPException(400, "This link is invalid or expired.")
    return user_id

@router.post("/auth/register", status_code=202)
def register(payload: Register, request: Request, db=Depends(database)):
    throttle(request, "register")
    if not payload.accept_terms:
        raise HTTPException(422, "Accept Terms and Privacy to continue.")
    timestamp = now()
    try:
        user_id = db.execute(users.insert().values(email=payload.email.lower(), full_name=payload.full_name.strip(),
            password_hash=hasher.hash(payload.password), created_at=timestamp, updated_at=timestamp)).inserted_primary_key[0]
        db.commit()
    except IntegrityError:
        db.rollback()
        logger.info("register: stage=skipped reason=duplicate_email")
    else:
        logger.info("register: stage=user_created user_id=%s", user_id)
        deliver(db, {"id": user_id, "email": payload.email.lower(), "full_name": payload.full_name.strip()},
                verifications, "verify-email", 1440, resend=False)
    return {"message": "If registration is available for that address, check your email for a verification link."}

@router.post("/auth/login")
def login(payload: Login, request: Request, response: Response, db=Depends(database)):
    throttle(request, "login")
    user = find_email(db, payload.email)
    valid = password_matches(payload.password, user["password_hash"] if user else None)
    if not valid or not user["email_verified"] or user["account_status"] != "active":
        raise HTTPException(401, "Could not sign in. Check your credentials and verify your email.")
    issue_session(db, response, user["id"], payload.remember, request.cookies.get(COOKIE))
    return public(user)

@router.get("/auth/me")
@router.get("/users/profile")
def me(user=Depends(required), db=Depends(database)):
    subscription = db.execute(select(subscriptions.c.plan, subscriptions.c.status)
        .where(subscriptions.c.user_id == user["id"])).mappings().first()
    return {**public(user), "subscription": dict(subscription) if subscription else {"plan": "free", "status": "active"}}

@router.patch("/users/profile")
def profile(payload: Profile, user=Depends(required), db=Depends(database)):
    db.execute(update(users).where(users.c.id == user["id"]).values(full_name=payload.full_name.strip(), updated_at=now()))
    db.commit()
    return public({**user, "full_name": payload.full_name.strip()})

def revoke_all(db, user_id):
    db.execute(update(sessions).where(sessions.c.user_id == user_id, sessions.c.revoked_at.is_(None)).values(revoked_at=now()))

@router.post("/auth/logout")
def logout(request: Request, response: Response, db=Depends(database)):
    cookie = request.cookies.get(COOKIE)
    if cookie:
        db.execute(update(sessions).where(sessions.c.session_token_hash == digest(cookie)).values(revoked_at=now()))
        db.commit()
    response.delete_cookie(COOKIE, secure=SECURE, httponly=True, samesite="lax")
    return {"ok": True}

@router.post("/auth/logout-all")
def logout_all(response: Response, user=Depends(required), db=Depends(database)):
    revoke_all(db, user["id"])
    db.commit()
    response.delete_cookie(COOKIE, secure=SECURE, httponly=True, samesite="lax")
    return {"ok": True}

@router.post("/auth/forgot-password")
@router.post("/auth/resend-verification")
def email_link(payload: Email, request: Request, db=Depends(database)):
    throttle(request, "email")
    is_forgot = request.url.path.endswith("forgot-password")
    action = "forgot_password" if is_forgot else "resend_verification"
    user = find_email(db, payload.email)
    if not user:
        logger.info("%s: stage=skipped reason=user_not_found", action)
    elif user["account_status"] != "active":
        logger.info("%s: stage=skipped reason=account_inactive user_id=%s", action, user["id"])
    elif is_forgot:
        if not user["email_verified"]:
            logger.info("forgot_password: stage=skipped reason=email_unverified user_id=%s", user["id"])
        elif not user["password_hash"]:
            logger.info("forgot_password: stage=skipped reason=oauth_only_no_password user_id=%s", user["id"])
        else:
            logger.info("forgot_password: stage=eligible user_id=%s", user["id"])
            deliver(db, user, resets, "reset-password", 30)
    else:
        if user["email_verified"]:
            logger.info("resend_verification: stage=skipped reason=already_verified user_id=%s", user["id"])
        else:
            logger.info("resend_verification: stage=eligible user_id=%s", user["id"])
            deliver(db, user, verifications, "verify-email", 1440, resend=True)
    return {"message": "If your account is eligible, check your email for a link."}

@router.post("/auth/verify-email")
def verify(payload: Token, response: Response, request: Request, db=Depends(database)):
    throttle(request, "verify")
    user_id = consume(db, verifications, payload.token)
    changed = db.execute(update(users).where(users.c.id == user_id, users.c.email_verified.is_(False),
        users.c.account_status == "active").values(email_verified=True, updated_at=now()))
    if not changed.rowcount:
        raise HTTPException(400, "This verification link is no longer valid.")
    issue_session(db, response, user_id, previous=request.cookies.get(COOKIE))
    verified_user = db.execute(select(users).where(users.c.id == user_id)).mappings().first()
    if verified_user:
        deliver_notice(send_welcome_email, verified_user["email"], verified_user["full_name"])
    return {"ok": True}

def set_password(db, user_id, password):
    db.execute(update(users).where(users.c.id == user_id).values(password_hash=hasher.hash(password), updated_at=now()))
    db.execute(update(resets).where(resets.c.user_id == user_id, resets.c.used_at.is_(None)).values(used_at=now()))
    revoke_all(db, user_id)

@router.post("/auth/reset-password")
def reset(payload: Reset, request: Request, db=Depends(database)):
    throttle(request, "reset")
    user_id = consume(db, resets, payload.token)
    set_password(db, user_id, payload.password)
    db.commit()
    target_user = db.execute(select(users).where(users.c.id == user_id)).mappings().first()
    if target_user:
        deliver_notice(send_password_changed_email, target_user["email"], target_user["full_name"])
    return {"ok": True}

@router.post("/users/change-password")
def change(payload: Change, request: Request, response: Response, user=Depends(required), db=Depends(database)):
    throttle(request, "change")
    if not password_matches(payload.current_password, user["password_hash"]):
        raise HTTPException(400, "Current password could not be verified.")
    set_password(db, user["id"], payload.password)
    issue_session(db, response, user["id"])
    deliver_notice(send_password_changed_email, user["email"], user["full_name"])
    return {"ok": True}

def safe_next(value):
    return value if value.startswith("/") and not value.startswith("//") and not any(
        ch in value for ch in ("\\", "\r", "\n", "\t", "%")) else "/dashboard"

def google_config():
    client, secret = os.getenv("GOOGLE_CLIENT_ID"), os.getenv("GOOGLE_CLIENT_SECRET")
    if not client or not secret:
        raise HTTPException(503, "Google sign-in requires GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET on the backend.")
    return client, secret, os.getenv("GOOGLE_REDIRECT_URI") or f"{BACKEND}/api/v1/auth/google/callback"

@router.get("/auth/google")
def google(request: Request, next: str = "/dashboard"):
    client, _, callback = google_config()
    state, nonce, verifier = (secrets.token_urlsafe(32) for _ in range(3))
    import base64
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")
    query = urlencode(dict(
        client_id=client,
        redirect_uri=callback,
        response_type="code",
        scope="openid email profile",
        state=state,
        nonce=nonce,
        code_challenge=challenge,
        code_challenge_method="S256",
        prompt="select_account",
    ))
    result = RedirectResponse(f"https://accounts.google.com/o/oauth2/v2/auth?{query}", status_code=303)
    for name, value in dict(state=state, nonce=nonce, verifier=verifier, next=quote(safe_next(next), safe="")).items():
        result.set_cookie(f"google_{name}", value, max_age=600, secure=SECURE, httponly=True,
                          samesite="lax", path="/api/v1/auth/google/callback")
    return result

@router.get("/auth/google/callback")
def google_callback(request: Request, code: str = "", state: str = "", error: str = "", db=Depends(database)):
    from urllib.parse import unquote
    target = safe_next(unquote(request.cookies.get("google_next", "")))
    result = RedirectResponse(f"{FRONTEND}/auth/callback?{urlencode({'next': target})}", status_code=303)
    try:
        if error:
            logging.info("Google sign-in cancelled or denied: %s", error)
            result.headers["location"] = f"{FRONTEND}/auth/callback?error={'cancelled' if error == 'access_denied' else 'google'}"
            for name in ("state", "nonce", "verifier", "next"):
                result.delete_cookie(f"google_{name}", path="/api/v1/auth/google/callback", secure=SECURE, httponly=True)
            return result
        client, secret, callback = google_config()
        expected = request.cookies.get("google_state")
        if not expected or not hmac.compare_digest(expected, state) or not code:
            raise ValueError("state_or_code_missing")
        verifier = request.cookies.get("google_verifier")
        if not verifier:
            raise ValueError("pkce_verifier_missing")
        token = httpx.post("https://oauth2.googleapis.com/token", timeout=10, data=dict(
            code=code, client_id=client, client_secret=secret, redirect_uri=callback,
            grant_type="authorization_code", code_verifier=verifier))
        claims = verify_oauth2_token(token.raise_for_status().json()["id_token"], GoogleRequest(), client)
        expected_nonce = request.cookies.get("google_nonce")
        if not expected_nonce or not claims.get("nonce") or not hmac.compare_digest(claims["nonce"], expected_nonce):
            raise ValueError("nonce_mismatch")
        if claims.get("email_verified") is not True:
            raise ValueError("email_not_verified")
        subject, email = claims["sub"], claims["email"].lower()
        google_name = (claims.get("name") or email).strip()[:120]
        google_picture = claims.get("picture")
        linked = db.execute(select(identities.c.user_id).where(identities.c.provider == "google",
                            identities.c.provider_user_id == subject)).scalar_one_or_none()
        if linked:
            user = db.execute(select(users).where(users.c.id == linked)).mappings().one()
            # Keep Google profile picture fresh for existing Google users
            updates = {"updated_at": now()}
            if google_picture and user["profile_image"] != google_picture:
                updates["profile_image"] = google_picture
            if not user["full_name"] and google_name:
                updates["full_name"] = google_name
            if len(updates) > 1:
                db.execute(update(users).where(users.c.id == user["id"]).values(**updates))
        else:
            user = find_email(db, email)
            if user:
                signed_in = account(db, request.cookies.get(COOKIE))
                if not signed_in or signed_in["id"] != user["id"]:
                    result.headers["location"] = f"{FRONTEND}/auth/callback?error=link_required"
                    logging.warning("Google sign-in blocked: existing email requires explicit account linking")
                    for name in ("state", "nonce", "verifier", "next"):
                        result.delete_cookie(f"google_{name}", path="/api/v1/auth/google/callback", secure=SECURE, httponly=True)
                    return result
            else:
                timestamp = now()
                user_id = db.execute(users.insert().values(email=email,
                    full_name=google_name, profile_image=google_picture,
                    email_verified=True, created_at=timestamp, updated_at=timestamp)).inserted_primary_key[0]
                user = {"id": user_id, "account_status": "active", "is_new_google": True}
            db.execute(identities.insert().values(user_id=user["id"], provider="google", provider_user_id=subject))
        if user["account_status"] != "active":
            raise ValueError("account_disabled")
        issue_session(db, result, user["id"], previous=request.cookies.get(COOKIE))
        if user.get("is_new_google"):
            deliver_notice(send_welcome_email, email, google_name)
    except Exception as exc:
        db.rollback()
        logging.warning("Google sign-in rejected (%s)", type(exc).__name__)
        result.headers["location"] = f"{FRONTEND}/auth/callback?error=google"
    for name in ("state", "nonce", "verifier", "next"):
        result.delete_cookie(f"google_{name}", path="/api/v1/auth/google/callback", secure=SECURE, httponly=True)
    return result
