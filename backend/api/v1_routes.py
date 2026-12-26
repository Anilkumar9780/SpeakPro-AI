"""Versioned /api/v1 REST and WebSocket endpoints for Web, Mobile, and Desktop clients."""

from __future__ import annotations

import json
import random
import secrets
import string
from datetime import datetime, timedelta
from typing import Any

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy import desc
from sqlalchemy.orm import Session

from backend.ai.ollama_client import ollama_client
from backend.api.routes import (
    analyze_grammar,
    chat_turn,
    dashboard_data,
    end_session_feedback,
    evaluate_pronunciation,
    get_daily_plan,
    get_latest_interview,
    get_profile,
    get_roadmap,
    get_settings,
    health_check,
    list_mistakes,
    list_vocabulary,
    prepare_interview,
    run_initial_assessment,
    update_profile,
    update_settings,
)
from backend.api.schemas import (
    AssessmentRequest,
    ChatTurnRequest,
    GrammarAnalyzeRequest,
    ProfileUpdateRequest,
    SettingsUpdateRequest,
    TTSSpeakRequest,
    VocabCreateRequest,
)
from backend.core.config import settings
from backend.core.security import (
    auth_rate_limiter,
    create_token,
    decode_token,
    get_lan_ipv4_addresses,
    hash_password,
    is_local_request,
    require_local_or_authenticated,
    verify_password,
)
from backend.database.db import get_db
from backend.database.models import (
    AppSettingsModel,
    ConversationMessage,
    ConversationSession,
    MistakeRecord,
    PairedDevice,
    PairingCode,
    UserAccount,
    VocabularyItem,
)
from backend.pronunciation.pronunciation_service import PRONUNCIATION_DRILLS
from backend.services.hardware import detect_hardware, recommend_models
from backend.speech.stt_service import stt_service
from backend.speech.tts_service import tts_service

v1_router = APIRouter(prefix="/api/v1")


class RegisterRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=80)
    password: str = Field(..., min_length=8)
    name: str = "Developer"


class LoginRequest(BaseModel):
    username: str
    password: str


class RefreshRequest(BaseModel):
    refresh_token: str


class PairDeviceRequest(BaseModel):
    pairing_code: str = Field(..., min_length=6, max_length=12)
    device_name: str = Field(..., min_length=1, max_length=120)
    platform: str = "android"


class SessionCreateRequest(BaseModel):
    mode: str = "free"
    topic: str = "Free Conversation"
    correction_mode: str = "instant"


class VocabQuizRequest(BaseModel):
    count: int = Field(5, ge=1, le=20)


# ---------------------------------------------------------------------------
# Authentication
# ---------------------------------------------------------------------------
@v1_router.post("/auth/register", tags=["auth"])
def register(payload: RegisterRequest, request: Request, db: Session = Depends(get_db)) -> dict[str, Any]:
    auth_rate_limiter.check(request.client.host if request.client else "local")
    existing = db.query(UserAccount).filter(UserAccount.username == payload.username.strip().lower()).first()
    if existing:
        raise HTTPException(status_code=409, detail="Username already exists.")

    acc = UserAccount(
        username=payload.username.strip().lower(),
        password_hash=hash_password(payload.password),
        name=payload.name,
    )
    db.add(acc)
    db.commit()
    db.refresh(acc)

    access = create_token({"sub": str(acc.id), "username": acc.username, "kind": "user"}, 3600)
    refresh = create_token({"sub": str(acc.id), "kind": "refresh"}, 86400 * 30)
    return {"access_token": access, "refresh_token": refresh, "token_type": "bearer", "expires_in": 3600}


@v1_router.post("/auth/login", tags=["auth"])
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)) -> dict[str, Any]:
    auth_rate_limiter.check(request.client.host if request.client else "local")
    acc = db.query(UserAccount).filter(UserAccount.username == payload.username.strip().lower()).first()
    if not acc or not verify_password(payload.password, acc.password_hash):
        raise HTTPException(status_code=401, detail="Invalid credentials.")

    access = create_token({"sub": str(acc.id), "username": acc.username, "kind": "user"}, 3600)
    refresh = create_token({"sub": str(acc.id), "kind": "refresh"}, 86400 * 30)
    return {"access_token": access, "refresh_token": refresh, "token_type": "bearer", "expires_in": 3600}


@v1_router.post("/auth/refresh", tags=["auth"])
def refresh_token(payload: RefreshRequest) -> dict[str, Any]:
    decoded = decode_token(payload.refresh_token)
    if decoded.get("kind") != "refresh":
        raise HTTPException(status_code=401, detail="Invalid refresh token.")
    access = create_token({"sub": decoded["sub"], "kind": "user"}, 3600)
    return {"access_token": access, "refresh_token": payload.refresh_token, "token_type": "bearer", "expires_in": 3600}


@v1_router.post("/auth/logout", tags=["auth"])
def logout() -> dict[str, bool]:
    return {"logged_out": True}


# ---------------------------------------------------------------------------
# Device Pairing (Laptop <-> Mobile over Local Wi-Fi)
# ---------------------------------------------------------------------------
@v1_router.post("/devices/pairing-code", tags=["devices"])
def create_pairing_code(request: Request, db: Session = Depends(get_db)) -> dict[str, Any]:
    if not is_local_request(request):
        raise HTTPException(status_code=403, detail="Pairing codes can only be generated from the host computer.")

    code = "".join(random.choices(string.ascii_uppercase + string.digits, k=6))
    expires = datetime.utcnow() + timedelta(minutes=5)
    db.add(PairingCode(code=code, expires_at=expires))
    db.commit()

    lan_ips = get_lan_ipv4_addresses()
    lan_urls = [f"http://{ip}:{settings.port}" for ip in lan_ips] or [f"http://127.0.0.1:{settings.port}"]
    qr_payload = json.dumps({"server_url": lan_urls[0], "pairing_code": code})

    return {
        "pairing_code": code,
        "expires_in_seconds": 300,
        "lan_urls": lan_urls,
        "qr_payload": qr_payload,
    }


@v1_router.post("/devices/pair", tags=["devices"])
def pair_device(payload: PairDeviceRequest, request: Request, db: Session = Depends(get_db)) -> dict[str, Any]:
    auth_rate_limiter.check(request.client.host if request.client else "local")
    record = (
        db.query(PairingCode)
        .filter(PairingCode.code == payload.pairing_code.strip().upper(), PairingCode.used.is_(False))
        .first()
    )
    if not record or record.expires_at < datetime.utcnow():
        raise HTTPException(status_code=400, detail="Invalid or expired pairing code.")

    record.used = True
    jti = secrets.token_hex(12)
    device = PairedDevice(
        device_name=payload.device_name,
        platform=payload.platform,
        token_jti=jti,
        trusted=True,
    )
    db.add(device)
    db.commit()
    db.refresh(device)

    access = create_token({"sub": f"device:{device.id}", "device_id": device.id, "kind": "device", "jti": jti}, 86400 * 30)
    refresh = create_token({"sub": f"device:{device.id}", "device_id": device.id, "kind": "refresh"}, 86400 * 90)
    return {
        "device": {
            "id": device.id,
            "device_name": device.device_name,
            "platform": device.platform,
            "trusted": device.trusted,
            "last_seen_at": device.last_seen_at.isoformat(),
            "created_at": device.created_at.isoformat(),
        },
        "tokens": {"access_token": access, "refresh_token": refresh, "token_type": "bearer", "expires_in": 86400 * 30},
    }


@v1_router.get("/devices", tags=["devices"])
def list_devices(_auth=Depends(require_local_or_authenticated), db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    devices = db.query(PairedDevice).order_by(desc(PairedDevice.created_at)).all()
    return [
        {
            "id": d.id,
            "device_name": d.device_name,
            "platform": d.platform,
            "trusted": d.trusted,
            "last_seen_at": d.last_seen_at.isoformat(),
            "created_at": d.created_at.isoformat(),
        }
        for d in devices
    ]


@v1_router.delete("/devices/{device_id}", tags=["devices"])
def revoke_device(device_id: int, _auth=Depends(require_local_or_authenticated), db: Session = Depends(get_db)) -> dict[str, bool]:
    device = db.query(PairedDevice).filter(PairedDevice.id == device_id).first()
    if not device:
        raise HTTPException(status_code=404, detail="Device not found.")
    device.trusted = False
    db.commit()
    return {"revoked": True}


# ---------------------------------------------------------------------------
# User & Preferences
# ---------------------------------------------------------------------------
@v1_router.get("/users/me", tags=["users"])
def users_me(_auth=Depends(require_local_or_authenticated), db: Session = Depends(get_db)) -> dict[str, Any]:
    return get_profile(db)


@v1_router.patch("/users/me", tags=["users"])
def users_update_me(payload: ProfileUpdateRequest, _auth=Depends(require_local_or_authenticated), db: Session = Depends(get_db)) -> dict[str, Any]:
    return update_profile(payload, db)


@v1_router.get("/users/preferences", tags=["users"])
def users_get_preferences(_auth=Depends(require_local_or_authenticated), db: Session = Depends(get_db)) -> dict[str, Any]:
    cfg = db.query(AppSettingsModel).first()
    base = get_settings(db)
    base["lan_access_enabled"] = cfg.lan_access_enabled if cfg else False
    base["active_teacher_persona"] = cfg.active_teacher_persona if cfg else "friendly_coach"
    return base


@v1_router.patch("/users/preferences", tags=["users"])
def users_update_preferences(
    payload: SettingsUpdateRequest,
    lan_access_enabled: bool | None = None,
    _auth=Depends(require_local_or_authenticated),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    res = update_settings(payload, db)
    if lan_access_enabled is not None:
        cfg = db.query(AppSettingsModel).first()
        if cfg:
            cfg.lan_access_enabled = lan_access_enabled
            db.commit()
        res["lan_access_enabled"] = lan_access_enabled
    return res


# ---------------------------------------------------------------------------
# AI Conversation & Sessions
# ---------------------------------------------------------------------------
@v1_router.post("/chat", tags=["chat"])
async def v1_chat(payload: ChatTurnRequest, _auth=Depends(require_local_or_authenticated), db: Session = Depends(get_db)) -> dict[str, Any]:
    return await chat_turn(payload, db)


@v1_router.post("/sessions", tags=["sessions"])
def v1_create_session(payload: SessionCreateRequest, _auth=Depends(require_local_or_authenticated), db: Session = Depends(get_db)) -> dict[str, Any]:
    s = ConversationSession(mode=payload.mode, topic=payload.topic, correction_mode=payload.correction_mode)
    db.add(s)
    db.commit()
    db.refresh(s)
    return {"id": s.id, "mode": s.mode, "topic": s.topic, "started_at": s.started_at.isoformat()}


@v1_router.get("/sessions", tags=["sessions"])
def v1_list_sessions(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    _auth=Depends(require_local_or_authenticated),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    total = db.query(ConversationSession).count()
    items = (
        db.query(ConversationSession)
        .order_by(desc(ConversationSession.started_at))
        .offset(offset)
        .limit(limit)
        .all()
    )
    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "items": [
            {
                "id": s.id,
                "mode": s.mode,
                "topic": s.topic,
                "duration_seconds": s.duration_seconds,
                "user_words_count": s.user_words_count,
                "avg_wpm": s.avg_wpm,
                "started_at": s.started_at.isoformat(),
                "ended_at": s.ended_at.isoformat() if s.ended_at else None,
            }
            for s in items
        ],
    }


@v1_router.get("/sessions/{session_id}", tags=["sessions"])
def v1_get_session(session_id: int, _auth=Depends(require_local_or_authenticated), db: Session = Depends(get_db)) -> dict[str, Any]:
    s = db.query(ConversationSession).filter(ConversationSession.id == session_id).first()
    if not s:
        raise HTTPException(status_code=404, detail="Session not found.")
    msgs = db.query(ConversationMessage).filter(ConversationMessage.session_id == session_id).order_by(ConversationMessage.id).all()
    return {
        "id": s.id,
        "mode": s.mode,
        "topic": s.topic,
        "summary": s.summary,
        "messages": [{"id": m.id, "role": m.role, "content": m.content, "created_at": m.created_at.isoformat()} for m in msgs],
    }


@v1_router.post("/sessions/{session_id}/end", tags=["sessions"])
async def v1_end_session(session_id: int, _auth=Depends(require_local_or_authenticated), db: Session = Depends(get_db)) -> dict[str, Any]:
    return await end_session_feedback(session_id, db)


# ---------------------------------------------------------------------------
# Speech (Transcribe & Synthesize)
# ---------------------------------------------------------------------------
@v1_router.post("/speech/transcribe", tags=["speech"])
async def v1_transcribe(
    audio: UploadFile = File(...),
    _auth=Depends(require_local_or_authenticated),
) -> dict[str, Any]:
    wav_bytes = await audio.read()
    return stt_service.transcribe_wav_bytes(wav_bytes)


@v1_router.post("/speech/synthesize", tags=["speech"])
def v1_synthesize(payload: TTSSpeakRequest, _auth=Depends(require_local_or_authenticated)) -> Response:
    wav_bytes, _engine, _ms = tts_service.synthesize_wav(payload.text, speed=payload.speed, voice=payload.voice)
    if not wav_bytes:
        raise HTTPException(status_code=500, detail="TTS synthesis failed.")
    return Response(content=wav_bytes, media_type="audio/wav")


@v1_router.get("/speech/speaker-profile", tags=["speech"])
def v1_get_speaker_profile(_auth=Depends(require_local_or_authenticated)) -> dict[str, Any]:
    from backend.speech.speaker_verifier import speaker_verifier

    return speaker_verifier.status()


@v1_router.post("/speech/speaker-profile/enroll", tags=["speech"])
def v1_enroll_speaker_profile(
    payload: dict[str, Any],
    _auth=Depends(require_local_or_authenticated),
) -> dict[str, Any]:
    import base64
    from backend.speech.speaker_verifier import speaker_verifier

    b64 = str(payload.get("pcm16_base64", ""))
    consent = bool(payload.get("consent", False))
    if not b64:
        raise HTTPException(status_code=400, detail="pcm16_base64 is required.")
    try:
        return speaker_verifier.enroll(base64.b64decode(b64), consent=consent, sample_rate=16000)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@v1_router.post("/speech/speaker-profile/toggle", tags=["speech"])
def v1_toggle_speaker_profile(
    payload: dict[str, Any],
    _auth=Depends(require_local_or_authenticated),
) -> dict[str, Any]:
    from backend.speech.speaker_verifier import speaker_verifier

    try:
        return speaker_verifier.set_enabled(bool(payload.get("enabled", False)))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@v1_router.delete("/speech/speaker-profile", tags=["speech"])
def v1_delete_speaker_profile(_auth=Depends(require_local_or_authenticated)) -> dict[str, Any]:
    from backend.speech.speaker_verifier import speaker_verifier

    return speaker_verifier.delete_profile()


# ---------------------------------------------------------------------------
# Learning, Grammar, Pronunciation, Vocabulary, Interviews, Analytics
# ---------------------------------------------------------------------------
@v1_router.get("/learning/roadmap", tags=["learning"])
def v1_roadmap(_auth=Depends(require_local_or_authenticated), db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    return get_roadmap(db)


@v1_router.get("/learning/daily-plan", tags=["learning"])
def v1_daily_plan(_auth=Depends(require_local_or_authenticated), db: Session = Depends(get_db)) -> dict[str, Any]:
    return get_daily_plan(db)


@v1_router.post("/learning/assessment", tags=["learning"])
async def v1_assessment(payload: AssessmentRequest, _auth=Depends(require_local_or_authenticated), db: Session = Depends(get_db)) -> dict[str, Any]:
    return await run_initial_assessment(payload, db)


@v1_router.get("/learning/recommendations", tags=["learning"])
def v1_recommendations(_auth=Depends(require_local_or_authenticated), db: Session = Depends(get_db)) -> dict[str, Any]:
    mistakes = db.query(MistakeRecord).filter(MistakeRecord.mastered.is_(False)).limit(3).all()
    due_vocab = db.query(VocabularyItem).filter(VocabularyItem.status != "learned").limit(3).all()
    return {
        "focus_mistakes": [{"id": m.id, "category": m.category, "corrected": m.corrected_sentence} for m in mistakes],
        "recommended_words": [{"id": v.id, "word": v.word, "hindi_meaning": v.hindi_meaning} for v in due_vocab],
        "recommended_mode": "developer" if not mistakes else "grammar",
    }


@v1_router.post("/grammar/analyze", tags=["grammar"])
async def v1_grammar_analyze(payload: GrammarAnalyzeRequest, _auth=Depends(require_local_or_authenticated), db: Session = Depends(get_db)) -> dict[str, Any]:
    cfg = db.query(AppSettingsModel).first()
    return await analyze_grammar(payload.sentence, model=cfg.llm_model if cfg else None, include_hindi=payload.include_hindi)


@v1_router.get("/grammar/mistakes", tags=["grammar"])
def v1_mistakes(_auth=Depends(require_local_or_authenticated), db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    return list_mistakes(db)


@v1_router.post("/pronunciation/analyze", tags=["pronunciation"])
async def v1_pronunciation_analyze(
    target_text: str = Form(...),
    focus_area: str = Form("general"),
    audio: UploadFile = File(...),
    _auth=Depends(require_local_or_authenticated),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return await evaluate_pronunciation(target_text=target_text, focus_area=focus_area, audio=audio, db=db)


@v1_router.get("/pronunciation/exercises", tags=["pronunciation"])
def v1_pronunciation_exercises(_auth=Depends(require_local_or_authenticated)) -> list[dict[str, Any]]:
    return PRONUNCIATION_DRILLS


@v1_router.get("/vocabulary", tags=["vocabulary"])
def v1_vocabulary(_auth=Depends(require_local_or_authenticated), db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    return list_vocabulary(db)


@v1_router.post("/vocabulary", tags=["vocabulary"])
def v1_create_vocabulary(payload: VocabCreateRequest, _auth=Depends(require_local_or_authenticated), db: Session = Depends(get_db)) -> dict[str, Any]:
    item = VocabularyItem(**payload.model_dump(), saved=True)
    db.add(item)
    db.commit()
    db.refresh(item)
    return {"id": item.id, "word": item.word}


@v1_router.get("/vocabulary/revision", tags=["vocabulary"])
def v1_vocab_revision(_auth=Depends(require_local_or_authenticated), db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    items = db.query(VocabularyItem).filter(VocabularyItem.next_review_at <= datetime.utcnow()).limit(10).all()
    return [{"id": i.id, "word": i.word, "hindi_meaning": i.hindi_meaning, "english_definition": i.english_definition} for i in items]


@v1_router.post("/vocabulary/quiz", tags=["vocabulary"])
def v1_vocab_quiz(payload: VocabQuizRequest, _auth=Depends(require_local_or_authenticated), db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    items = db.query(VocabularyItem).all()
    selected = random.sample(items, min(payload.count, len(items)))
    return [
        {
            "id": i.id,
            "word": i.word,
            "hindi_meaning": i.hindi_meaning,
            "correct_definition": i.english_definition,
            "options": random.sample([x.english_definition for x in items[:4]], min(4, len(items))),
        }
        for i in selected
    ]


@v1_router.post("/interviews/start", tags=["interviews"])
async def v1_interviews_start(
    role_title: str = Form("Software Engineer"),
    resume_text: str = Form(""),
    job_description: str = Form(""),
    _auth=Depends(require_local_or_authenticated),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return await prepare_interview(role_title=role_title, resume_text=resume_text, job_description=job_description, resume_file=None, db=db)


@v1_router.get("/analytics/dashboard", tags=["analytics"])
def v1_analytics_dashboard(period: str = Query("weekly"), _auth=Depends(require_local_or_authenticated), db: Session = Depends(get_db)) -> dict[str, Any]:
    return dashboard_data(period=period, db=db)


@v1_router.get("/analytics/daily", tags=["analytics"])
def v1_analytics_daily(_auth=Depends(require_local_or_authenticated), db: Session = Depends(get_db)) -> dict[str, Any]:
    return dashboard_data(period="daily", db=db)


@v1_router.get("/analytics/weekly", tags=["analytics"])
def v1_analytics_weekly(_auth=Depends(require_local_or_authenticated), db: Session = Depends(get_db)) -> dict[str, Any]:
    return dashboard_data(period="weekly", db=db)


@v1_router.get("/analytics/monthly", tags=["analytics"])
def v1_analytics_monthly(_auth=Depends(require_local_or_authenticated), db: Session = Depends(get_db)) -> dict[str, Any]:
    return dashboard_data(period="monthly", db=db)


@v1_router.get("/analytics/progress", tags=["analytics"])
def v1_analytics_progress(_auth=Depends(require_local_or_authenticated), db: Session = Depends(get_db)) -> dict[str, Any]:
    return dashboard_data(period="monthly", db=db)


# ---------------------------------------------------------------------------
# System & Health
# ---------------------------------------------------------------------------
@v1_router.get("/health", tags=["system"])
async def v1_health(db: Session = Depends(get_db)) -> dict[str, Any]:
    return await health_check(db)


@v1_router.get("/system/models", tags=["system"])
async def v1_system_models() -> dict[str, Any]:
    specs = detect_hardware(str(settings.data_dir))
    rec = recommend_models(specs)
    ollama = await ollama_client.health()
    return {"installed": ollama.get("models", []), "recommended": rec["recommendations"]}


@v1_router.get("/system/status", tags=["system"])
async def v1_system_status(_auth=Depends(require_local_or_authenticated), db: Session = Depends(get_db)) -> dict[str, Any]:
    return await health_check(db)


@v1_router.get("/system/orchestration", tags=["system"])
def v1_system_orchestration(_auth=Depends(require_local_or_authenticated)) -> dict[str, Any]:
    from backend.orchestration.orchestrator import ai_orchestrator

    return ai_orchestrator.status_snapshot()


@v1_router.patch("/system/routing", tags=["system"])
def v1_update_routing(
    payload: dict[str, Any],
    _auth=Depends(require_local_or_authenticated),
) -> dict[str, Any]:
    from backend.orchestration.model_routing import model_routing

    task_type = str(payload.get("task_type", ""))
    model_name = str(payload.get("model_name", ""))
    device_pref = payload.get("device_preference")
    if not task_type or not model_name:
        raise HTTPException(status_code=400, detail="task_type and model_name are required.")
    try:
        return model_routing.update_route(task_type, model_name, device_pref)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


# ---------------------------------------------------------------------------
# Versioned WebSocket /api/v1/ws/chat (for text streaming on mobile/web)
# ---------------------------------------------------------------------------
@v1_router.websocket("/ws/chat")
async def v1_ws_chat(websocket: WebSocket) -> None:
    await websocket.accept()
    try:
        while True:
            msg = await websocket.receive()
            if msg.get("type") == "websocket.disconnect":
                break
            if "text" in msg and msg["text"]:
                data = json.loads(msg["text"])
                prompt = str(data.get("message", "")).strip()
                if prompt:
                    async for tok in ollama_client.stream_chat([{"role": "user", "content": prompt}]):
                        await websocket.send_text(json.dumps({"type": "token", "token": tok}))
                    await websocket.send_text(json.dumps({"type": "done"}))
    except WebSocketDisconnect:
        pass
