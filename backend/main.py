"""FlexSpeak AI FastAPI application entrypoint."""

from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.api.ai_interview_routes import ai_interview_router, ai_interview_ws_router
from backend.api.routes import router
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

# Restrict CORS to local frontend origins only
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        settings.frontend_origin,
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router)
app.include_router(v1_router)
app.include_router(ai_interview_router)
app.include_router(ws_router)
app.include_router(ai_interview_ws_router)
app.add_api_websocket_route("/api/v1/ws/voice", voice_call_ws)
