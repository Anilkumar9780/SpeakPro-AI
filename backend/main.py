"""FlexSpeak AI FastAPI application entrypoint."""

from __future__ import annotations

from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)

from backend.api.ai_interview_routes import ai_interview_router, ai_interview_ws_router
from backend.api.studio import router as studio_router
from backend.api.routes import router
from backend.api.account_routes import router as account_router, ORIGINS
from backend.core.account_boundary import AccountBoundary
from backend.api.v1_routes import v1_router
from backend.api.voice_ws import voice_call_ws, ws_router
from backend.core.config import settings
from backend.database.db import SessionLocal, init_db
from backend.services.curriculum_service import seed_initial_data


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    db = SessionLocal()
    try:
        seed_initial_data(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(AccountBoundary)
app.add_middleware(
    CORSMiddleware,
    allow_origins=sorted(ORIGINS),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(account_router)
app.include_router(router)
app.include_router(v1_router)
app.include_router(studio_router)
app.include_router(ai_interview_router)
app.include_router(ws_router)
app.include_router(ai_interview_ws_router)
app.add_api_websocket_route("/api/v1/ws/voice", voice_call_ws)


@app.get("/health", tags=["health"])
def health_check():
    """Lightweight container liveness probe."""
    return {"status": "ok", "service": "speakpro-backend"}


@app.get("/health/ready", tags=["health"])
def readiness_check():
    """Readiness probe verifying SQLite database connectivity."""
    from sqlalchemy import text

    db = SessionLocal()
    try:
        db.execute(text("SELECT 1"))
        return {"status": "ready", "database": "ok"}
    finally:
        db.close()
