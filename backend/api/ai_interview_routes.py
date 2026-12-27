"""Versioned REST API and real-time WebSocket handler for the AI Interview module."""

from __future__ import annotations

import asyncio
import base64
import json
import logging
import re
import uuid
from datetime import datetime
from typing import Any

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    UploadFile,
    WebSocket,
    WebSocketDisconnect,
)
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.ai.ollama_client import ollama_client
from backend.services.ai_interview_service import (
    candidate_message,
    decide,
    similar_question,
)
from backend.api.voice_ws import _pop_speakable_phrase
from backend.core.config import settings
from backend.core.security import require_local_or_authenticated
from backend.database.db import SessionLocal, get_db
from backend.database.models import (
    AIInterviewSession,
    AIInterviewTurn,
    AppSettingsModel,
)
from backend.orchestration.model_manager import model_manager
from backend.orchestration.orchestrator import ai_orchestrator
from backend.orchestration.services import (
    interview_intelligence_service,
    noise_suppression_service,
    speech_recognition_service,
    speech_synthesis_service,
)
from backend.services.ai_interview_service import (
    INTERVIEW_SECTIONS,
    analyze_resume_and_jd,
    build_interviewer_prompt,
    compute_wav_duration_and_word_timings,
    extract_resume_text,
    generate_coding_challenge,
    generate_interview_plan,
    generate_interview_report,
    review_coding_submission,
)
from backend.services.interview_turn_manager import (
    InterviewState,
    InterviewTurnManager,
    STATUS_LABELS,
    merge_transcript_segments,
)
from backend.speech.turn_detector import is_explicit_completion, is_thought_incomplete
from backend.speech.stt_service import stt_service
from backend.speech.tts_service import tts_service
from backend.speech.vad_service import AdaptiveSmartVAD

ai_interview_router = APIRouter(prefix="/api/v1/interviews", tags=["ai-interview"])
ai_interview_ws_router = APIRouter()


class CreateInterviewRequest(BaseModel):
    candidate_name: str = Field(min_length=1, max_length=120)
    candidate_email: str | None = Field(default=None, max_length=160)
    interview_type: str = "Technical Interview"
    target_role: str = Field(min_length=1, max_length=160)
    years_experience: float = Field(default=0.0, ge=0.0, le=50.0)
    current_designation: str = ""
    primary_skills: list[str] = Field(default_factory=list)
    secondary_skills: list[str] = Field(default_factory=list)
    preferred_language: str = "English"
    difficulty: str = "Intermediate"
    duration_minutes: int = 30
    focus_mode: str = "practice"
    job_description: str = ""


class UpdateInterviewRequest(BaseModel):
    candidate_name: str | None = None
    candidate_email: str | None = None
    interview_type: str | None = None
    target_role: str | None = None
    years_experience: float | None = None
    current_designation: str | None = None
    primary_skills: list[str] | None = None
    secondary_skills: list[str] | None = None
    preferred_language: str | None = None
    difficulty: str | None = None
    duration_minutes: int | None = None
    focus_mode: str | None = None
    job_description: str | None = None
    extracted_resume: dict[str, Any] | None = None
    status: str | None = None


class InterviewEventRequest(BaseModel):
    event_type: str
    detail: str = ""
    counts_as_interruption: bool = False


class CodingSubmitRequest(BaseModel):
    code: str
    language: str = "javascript"


def _grounded_question(question, turns):
    """Do not let model-calculated tenure or fabricated metrics reach speech."""
    if not question.endswith("?") or re.search(
        r"\d|\b(?:months?|years?)\s+(?:of |as |at )", question, re.I
    ):
        return False
    return all(
        question.strip().casefold() != t.question_text.strip().casefold()
        and not similar_question(question, t.question_text)
        for t in turns
    )


def _answered_core(turns):
    return len(
        {
            " ".join(t.question_text.casefold().split()).rstrip("?.!")
            for t in turns
            if not t.is_follow_up
            and t.question_text.strip()
            and (t.answer_text or "").strip()
        }
    )


def _compute_progress(session: AIInterviewSession) -> dict[str, Any]:
    plan = session.interview_plan or {}
    sections = plan.get("sections") or [
        {"index": i, "name": n, "planned_questions": 2}
        for i, n in enumerate(INTERVIEW_SECTIONS)
    ]
    total_core = max(
        1,
        int(
            plan.get("total_core_questions")
            or sum(s.get("planned_questions", 2) for s in sections)
        ),
    )
    core_done = min(total_core, int(session.core_questions_asked or 0))
    pct = round(core_done * 100 / total_core)
    completed = 0
    sections = [dict(sec) for sec in sections]
    for sec in sections:
        completed += sec.get("planned_questions", 2)
        sec["state"] = (
            "Completed"
            if completed <= core_done
            else "Skipped"
            if session.status == "completed"
            else "In Progress"
            if sec["index"] == session.current_section_index
            else "Pending"
        )
    sec_idx = min(len(sections) - 1, max(0, int(session.current_section_index or 0)))
    total_sec = session.duration_minutes * 60
    remaining_sec = max(0, total_sec - int(session.elapsed_seconds or 0))
    return {
        "interview_id": session.id,
        "status": session.status,
        "progress_percent": pct,
        "current_section_index": sec_idx,
        "current_section_name": sections[sec_idx]["name"]
        if sections
        else INTERVIEW_SECTIONS[0],
        "total_sections": len(sections),
        "sections": sections,
        "core_questions_asked": core_done,
        "total_core_questions": total_core,
        "elapsed_seconds": session.elapsed_seconds,
        "remaining_seconds": remaining_sec,
        "focus_interruptions": session.focus_interruptions,
    }


def _serialize_session(
    s: AIInterviewSession, include_turns: bool = False
) -> dict[str, Any]:
    data: dict[str, Any] = {
        "id": s.id,
        "candidate_name": s.candidate_name,
        "candidate_email": s.candidate_email,
        "interview_type": s.interview_type,
        "target_role": s.target_role,
        "years_experience": s.years_experience,
        "current_designation": s.current_designation,
        "primary_skills": s.primary_skills or [],
        "secondary_skills": s.secondary_skills or [],
        "preferred_language": s.preferred_language,
        "difficulty": s.difficulty,
        "duration_minutes": s.duration_minutes,
        "focus_mode": s.focus_mode,
        "status": s.status,
        "resume_filename": s.resume_filename,
        "has_resume": bool(
            s.resume_text or (s.extracted_resume or {}).get("source_id")
        ),
        "job_description": s.job_description,
        "extracted_resume": s.extracted_resume or {},
        "interview_plan": {
            k: v
            for k, v in (s.interview_plan or {}).items()
            if k != "context" and (s.focus_mode != "strict" or k != "questions")
        },
        "progress": _compute_progress(s),
        "focus_interruptions": s.focus_interruptions,
        "focus_events": s.focus_events or [],
        "coding_challenge": s.coding_challenge,
        "coding_submission": s.coding_submission,
        "overall_score": s.overall_score,
        "has_report": bool(s.report),
        "created_at": s.created_at.isoformat() if s.created_at else None,
        "started_at": s.started_at.isoformat() if s.started_at else None,
        "completed_at": s.completed_at.isoformat() if s.completed_at else None,
    }
    if include_turns:
        data["turns"] = [
            {
                "id": t.id,
                "section_index": t.section_index,
                "section_name": t.section_name,
                "question_index": t.question_index,
                "is_follow_up": t.is_follow_up,
                "question_text": t.question_text,
                "answer_text": t.answer_text,
                "duration_sec": t.duration_sec,
                "score_estimate": t.score_estimate,
            }
            for t in s.turns
        ]
    return data


@ai_interview_router.post("")
def create_interview(
    payload: CreateInterviewRequest,
    _auth=Depends(require_local_or_authenticated),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    plan = generate_interview_plan(
        target_role=payload.target_role,
        interview_type=payload.interview_type,
        difficulty=payload.difficulty,
        duration_minutes=payload.duration_minutes,
        primary_skills=payload.primary_skills,
        extracted_resume={},
    )
    session = AIInterviewSession(
        candidate_name=payload.candidate_name.strip(),
        candidate_email=payload.candidate_email,
        interview_type=payload.interview_type,
        target_role=payload.target_role.strip(),
        years_experience=payload.years_experience,
        current_designation=payload.current_designation.strip(),
        primary_skills=payload.primary_skills,
        secondary_skills=payload.secondary_skills,
        preferred_language=payload.preferred_language,
        difficulty=payload.difficulty,
        duration_minutes=payload.duration_minutes,
        focus_mode=payload.focus_mode
        if payload.focus_mode in ("practice", "strict")
        else "practice",
        job_description=payload.job_description,
        interview_plan=plan,
        status="setup",
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return _serialize_session(session)


@ai_interview_router.post("/resume")
async def upload_interview_resume(
    interview_id: int | None = Form(None),
    job_description: str = Form(""),
    resume_file: UploadFile = File(...),
    _auth=Depends(require_local_or_authenticated),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    raw_bytes = await resume_file.read(10485761)
    try:
        resume_text = extract_resume_text(resume_file.filename or "resume", raw_bytes)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    extracted = await analyze_resume_and_jd(resume_text, job_description)
    if interview_id:
        session = (
            db.query(AIInterviewSession)
            .filter(AIInterviewSession.id == interview_id)
            .first()
        )
        if not session:
            raise HTTPException(status_code=404, detail="Interview not found.")
        if (session.interview_plan or {}).get("context"):
            raise HTTPException(409, "Create a new attempt to change the resume.")
        ai_orchestrator.pop_prepared_intro(session.id)
        session.resume_filename = resume_file.filename
        session.resume_text = resume_text
        if job_description:
            session.job_description = job_description
        session.extracted_resume = extracted
        if not session.primary_skills and extracted.get("technical_skills"):
            session.primary_skills = extracted["technical_skills"][:12]
        session.interview_plan = generate_interview_plan(
            target_role=session.target_role,
            interview_type=session.interview_type,
            difficulty=session.difficulty,
            duration_minutes=session.duration_minutes,
            primary_skills=session.primary_skills or [],
            extracted_resume=extracted,
        )
        db.commit()
        db.refresh(session)
        return {
            "interview_id": session.id,
            "filename": session.resume_filename,
            "extracted_resume": extracted,
            "interview_plan": _serialize_session(session)["interview_plan"],
            "message": "We have analyzed your resume and prepared a personalized interview.",
        }

    return {
        "filename": resume_file.filename,
        "extracted_resume": extracted,
        "message": "We have analyzed your resume and prepared a personalized interview.",
    }


@ai_interview_router.post("/{interview_id}/analyze")
async def analyze_existing_interview(
    interview_id: int,
    _auth=Depends(require_local_or_authenticated),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    session = (
        db.query(AIInterviewSession)
        .filter(AIInterviewSession.id == interview_id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="Interview not found.")
    if (session.interview_plan or {}).get("context"):
        raise HTTPException(409, "Use My Resumes to review this version.")
    extracted = await analyze_resume_and_jd(
        session.resume_text, session.job_description
    )
    session.extracted_resume = extracted
    ai_orchestrator.pop_prepared_intro(session.id)
    session.interview_plan = generate_interview_plan(
        target_role=session.target_role,
        interview_type=session.interview_type,
        difficulty=session.difficulty,
        duration_minutes=session.duration_minutes,
        primary_skills=session.primary_skills or extracted.get("technical_skills", []),
        extracted_resume=extracted,
    )
    db.commit()
    db.refresh(session)
    return _serialize_session(session)


@ai_interview_router.patch("/{interview_id}")
def update_interview(
    interview_id: int,
    payload: UpdateInterviewRequest,
    _auth=Depends(require_local_or_authenticated),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    session = (
        db.query(AIInterviewSession)
        .filter(AIInterviewSession.id == interview_id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="Interview not found.")
    if (session.interview_plan or {}).get("context"):
        raise HTTPException(
            409, "Create a new attempt to change a confirmed interview."
        )
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(session, field, value)
    ai_orchestrator.pop_prepared_intro(interview_id)
    session.interview_plan = generate_interview_plan(
        target_role=session.target_role,
        interview_type=session.interview_type,
        difficulty=session.difficulty,
        duration_minutes=session.duration_minutes,
        primary_skills=session.primary_skills or [],
        extracted_resume=session.extracted_resume or {},
    )
    db.commit()
    db.refresh(session)
    return _serialize_session(session)


@ai_interview_router.get("/history")
def list_interview_history(
    _auth=Depends(require_local_or_authenticated),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    sessions = (
        db.query(AIInterviewSession)
        .order_by(AIInterviewSession.created_at.desc())
        .limit(50)
        .all()
    )
    completed = [
        s for s in sessions if s.status == "completed" and s.overall_score is not None
    ]
    avg_score = (
        round(sum(s.overall_score for s in completed) / len(completed), 1)
        if completed
        else None
    )
    weak_skills: list[str] = []
    for s in completed[:5]:
        for w in (s.report or {}).get("weak_areas") or []:
            if w not in weak_skills:
                weak_skills.append(w)

    return {
        "interviews": [_serialize_session(s) for s in sessions],
        "stats": {
            "total_interviews": len(sessions),
            "completed_interviews": len(completed),
            "incomplete_interviews": sum(
                1
                for s in sessions
                if s.status in ("setup", "ready", "in_progress", "paused")
            ),
            "average_practice_score": avg_score,
            "skills_to_improve": weak_skills[:6],
        },
    }


@ai_interview_router.get("/{interview_id}")
def get_interview(
    interview_id: int,
    _auth=Depends(require_local_or_authenticated),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    session = (
        db.query(AIInterviewSession)
        .filter(AIInterviewSession.id == interview_id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="Interview not found.")
    return _serialize_session(session, include_turns=True)


@ai_interview_router.get("/{interview_id}/progress")
def get_interview_progress(
    interview_id: int,
    _auth=Depends(require_local_or_authenticated),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    session = (
        db.query(AIInterviewSession)
        .filter(AIInterviewSession.id == interview_id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="Interview not found.")
    return _compute_progress(session)


@ai_interview_router.post("/{interview_id}/warmup")
async def warm_interview_voice(
    interview_id: int, _auth=Depends(require_local_or_authenticated)
) -> dict[str, Any]:
    return await asyncio.to_thread(tts_service.warmup)


@ai_interview_router.post("/{interview_id}/prepare")
async def prepare_interview_session(
    interview_id: int,
    _auth=Depends(require_local_or_authenticated),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Pre-generate personalized opening audio and warm up models before Start Interview."""
    session = (
        db.query(AIInterviewSession)
        .filter(AIInterviewSession.id == interview_id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="Interview not found.")
    cfg = db.query(AppSettingsModel).first()
    if session.status == "completed":
        raise HTTPException(409, "This interview is complete. Create a retry.")
    if any(t.question_text for t in session.turns):
        return {"ready": True, "resume": True, "interview_id": interview_id}
    prepared = await ai_orchestrator.prepare_interview_intro(
        session,
        voice=cfg.tts_voice if cfg else settings.tts_voice,
        speed=cfg.ai_speaking_speed if cfg else 1.0,
    )
    return {
        "interview_id": interview_id,
        "ready": True,
        "prep_ms": prepared["prep_ms"],
        "tts_engine": prepared["tts_engine"],
        "text": prepared["text"],
    }


@ai_interview_router.post("/{interview_id}/start")
def start_interview(
    interview_id: int,
    _auth=Depends(require_local_or_authenticated),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    session = (
        db.query(AIInterviewSession)
        .filter(AIInterviewSession.id == interview_id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="Interview not found.")
    if session.status == "completed":
        raise HTTPException(409, "Start a new attempt.")
    if not session.started_at:
        session.started_at = datetime.utcnow()
    session.status = "in_progress"
    db.commit()
    db.refresh(session)
    return _serialize_session(session)


@ai_interview_router.post("/{interview_id}/pause")
def pause_interview(
    interview_id: int,
    _auth=Depends(require_local_or_authenticated),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    session = (
        db.query(AIInterviewSession)
        .filter(AIInterviewSession.id == interview_id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="Interview not found.")
    session.status = "paused"
    db.commit()
    db.refresh(session)
    return _serialize_session(session)


@ai_interview_router.post("/{interview_id}/resume")
def resume_interview(
    interview_id: int,
    _auth=Depends(require_local_or_authenticated),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    session = (
        db.query(AIInterviewSession)
        .filter(AIInterviewSession.id == interview_id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="Interview not found.")
    session.status = "in_progress"
    db.commit()
    db.refresh(session)
    return _serialize_session(session)


@ai_interview_router.post("/{interview_id}/events")
def record_interview_event(
    interview_id: int,
    payload: InterviewEventRequest,
    _auth=Depends(require_local_or_authenticated),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    session = (
        db.query(AIInterviewSession)
        .filter(AIInterviewSession.id == interview_id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="Interview not found.")
    events = list(session.focus_events or [])
    events.append(
        {
            "timestamp": datetime.utcnow().isoformat(),
            "event_type": payload.event_type,
            "detail": payload.detail,
        }
    )
    session.focus_events = events[-100:]
    if payload.counts_as_interruption:
        session.focus_interruptions = int(session.focus_interruptions or 0) + 1
    db.commit()
    return {
        "focus_interruptions": session.focus_interruptions,
        "event_count": len(session.focus_events),
    }


class CodingSessionSubmitRequest(BaseModel):
    question_index: int = Field(ge=0, le=3)
    code: str = Field(min_length=1, max_length=40000)
    language: str = "javascript"


class CodingDraftRequest(BaseModel):
    question_index: int = Field(ge=0, le=3)
    code: str = Field("", max_length=40000)
    language: str = "javascript"


def _build_four_coding_questions(
    target_role: str, difficulty: str, skills: list[str], language: str
) -> list[dict[str, Any]]:
    """Build 4 deterministic, role-tailored technical coding questions saved once per session."""
    skill_str = ", ".join(skills[:4]) if skills else target_role
    is_py = language == "python"
    return [
        {
            "index": 0,
            "title": "Array Deduplication & Frequency Ranking",
            "difficulty": difficulty,
            "topic": f"Data Structures ({skill_str})",
            "description": (
                f"Tailored for {target_role} ({difficulty}). Given a list of strings/identifiers, "
                "return the top K most frequent items sorted by highest frequency first, breaking ties alphabetically."
            ),
            "starter_code": (
                "def top_k_frequent(items, k):\n    # Return top k items by frequency (tie-break alphabetically)\n    pass\n"
                if is_py
                else "function topKFrequent(items, k) {\n  // Return top k items by frequency (tie-break alphabetically)\n}\n"
            ),
        },
        {
            "index": 1,
            "title": "Sliding Window Rate Limiter",
            "difficulty": difficulty,
            "topic": "Algorithms & System Logic",
            "description": (
                f"Tailored for {target_role} ({difficulty}). Implement a rate limiter that allows at most `limit` "
                "requests per `windowMs` for each userId. Expired timestamps must be cleaned up efficiently."
            ),
            "starter_code": (
                "class RateLimiter:\n    def __init__(self, limit, window_ms):\n        self.limit = limit\n        self.window_ms = window_ms\n\n    def allow(self, user_id, timestamp_ms):\n        # Return True if allowed, False otherwise\n        pass\n"
                if is_py
                else "class RateLimiter {\n  constructor(limit, windowMs) {\n    this.limit = limit;\n    this.windowMs = windowMs;\n  }\n\n  allow(userId, timestampMs) {\n    // Return true if allowed, false otherwise\n  }\n}\n"
            ),
        },
        {
            "index": 2,
            "title": "Safe Nested Object Merger / Deep Clone",
            "difficulty": difficulty,
            "topic": f"Practical Engineering ({skill_str})",
            "description": (
                f"Tailored for {target_role} ({difficulty}). Write a function that deeply merges two configuration "
                "objects without mutating either input. Arrays should be replaced cleanly, and nested dicts/objects merged recursively."
            ),
            "starter_code": (
                "def deep_merge(base, override):\n    # Return a new merged dict without mutating inputs\n    pass\n"
                if is_py
                else "function deepMerge(base, override) {\n  // Return a new merged object without mutating inputs\n}\n"
            ),
        },
        {
            "index": 3,
            "title": "Async Retry with Exponential Backoff",
            "difficulty": difficulty,
            "topic": "Reliability & Problem Solving",
            "description": (
                f"Tailored for {target_role} ({difficulty}). Implement a helper that executes an operation up to "
                "`maxRetries` times, waiting exponentially longer after each failure, and raises/rejects with the last error if all attempts fail."
            ),
            "starter_code": (
                "async def retry_with_backoff(fn, max_retries=3, base_delay=0.1):\n    # Retry fn with exponential backoff\n    pass\n"
                if is_py
                else "async function retryWithBackoff(fn, maxRetries = 3, baseDelayMs = 100) {\n  // Retry fn with exponential backoff\n}\n"
            ),
        },
    ]


def _score_coding_rubric(code: str, review_result: dict[str, Any]) -> dict[str, Any]:
    review = review_result.get("review") or {}
    base = review.get("score")
    non_empty_lines = [l for l in code.splitlines() if l.strip() and not l.strip().startswith(("//", "#"))]
    if base is None:
        base = min(90, max(35, 30 + len(non_empty_lines) * 6))
    base = int(max(0, min(100, round(float(base)))))
    has_return = bool(re.search(r"\breturn\b", code))
    has_cond = bool(re.search(r"\b(if|for|while|map|filter|reduce|try)\b", code))
    return {
        "overall": base,
        "correctness": base,
        "logic": min(100, max(20, base + (4 if has_cond else -8))),
        "code_quality": min(100, max(25, base + (3 if len(non_empty_lines) >= 4 else -6))),
        "efficiency": min(100, max(25, base - 2 + (5 if has_return else -5))),
        "problem_solving": min(100, max(25, base + (2 if has_return and has_cond else -4))),
        "feedback": str(review.get("summary") or review.get("feedback") or "Solution evaluated by AI."),
    }


def _compute_final_coding_assessment(submissions: dict[str, Any]) -> dict[str, Any]:
    metrics = ["correctness", "logic", "code_quality", "efficiency", "problem_solving"]
    items = [submissions[k]["scores"] for k in sorted(submissions.keys())]
    avg = lambda key: round(sum(it[key] for it in items) / len(items)) if items else 0
    scores = {m: avg(m) for m in metrics}
    overall = round(sum(scores.values()) / len(metrics)) if metrics else 0
    strengths = [m.replace("_", " ").title() for m, v in scores.items() if v >= 70]
    improvements = [m.replace("_", " ").title() for m, v in scores.items() if v < 70]
    return {
        "overall_score": overall,
        "scores": scores,
        "questions_completed": len(items),
        "strengths": strengths or ["Completed all 4 coding challenges"],
        "improvements": improvements or ["Practice edge-case handling and optimal complexity"],
        "summary": (
            f"Completed all 4 technical coding challenges with an overall coding assessment of {overall}%."
        ),
    }


@ai_interview_router.post("/{interview_id}/coding/session/init")
async def init_coding_session(
    interview_id: int,
    language: str = "javascript",
    _auth=Depends(require_local_or_authenticated),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Generate and persist exactly 4 fixed coding questions ONCE per interview session."""
    session = (
        db.query(AIInterviewSession)
        .filter(AIInterviewSession.id == interview_id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="Interview not found.")

    existing = session.coding_challenge or {}
    if isinstance(existing.get("questions"), list) and len(existing["questions"]) == 4:
        return existing

    questions = _build_four_coding_questions(
        session.target_role,
        session.difficulty,
        list(session.primary_skills or []),
        language,
    )
    state = {
        "mode": "four_question",
        "language": language,
        "questions": questions,
        "current_index": 0,
        "drafts": {},
        "submissions": {},
        "final_assessment": None,
        "created_at": datetime.utcnow().isoformat(),
    }
    session.coding_challenge = state
    db.commit()
    return state


@ai_interview_router.patch("/{interview_id}/coding/session/draft")
def save_coding_session_draft(
    interview_id: int,
    payload: CodingDraftRequest,
    _auth=Depends(require_local_or_authenticated),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Persist code draft without ever modifying or replacing the fixed question."""
    session = (
        db.query(AIInterviewSession)
        .filter(AIInterviewSession.id == interview_id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="Interview not found.")
    state = dict(session.coding_challenge or {})
    drafts = dict(state.get("drafts") or {})
    drafts[str(payload.question_index)] = {
        "code": payload.code,
        "language": payload.language,
    }
    state["drafts"] = drafts
    session.coding_challenge = state
    db.commit()
    return {"saved": True, "question_index": payload.question_index}


@ai_interview_router.post("/{interview_id}/coding/session/submit")
async def submit_coding_session_answer(
    interview_id: int,
    payload: CodingSessionSubmitRequest,
    _auth=Depends(require_local_or_authenticated),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Evaluate the submitted code for the fixed question and advance only after submission."""
    session = (
        db.query(AIInterviewSession)
        .filter(AIInterviewSession.id == interview_id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="Interview not found.")
    state = dict(session.coding_challenge or {})
    questions = state.get("questions") or []
    if len(questions) != 4:
        raise HTTPException(409, "Initialize coding session first.")
    q = questions[payload.question_index]
    result = await review_coding_submission(q, payload.code, payload.language)
    scored = _score_coding_rubric(payload.code, result)

    submissions = dict(state.get("submissions") or {})
    submissions[str(payload.question_index)] = {
        "question_index": payload.question_index,
        "title": q["title"],
        "language": payload.language,
        "code": payload.code,
        "scores": scored,
        "execution": result.get("execution"),
        "submitted_at": datetime.utcnow().isoformat(),
    }
    drafts = dict(state.get("drafts") or {})
    drafts[str(payload.question_index)] = {
        "code": payload.code,
        "language": payload.language,
    }
    state["submissions"] = submissions
    state["drafts"] = drafts
    state["current_index"] = min(3, len(submissions))
    if len(submissions) >= 4:
        state["final_assessment"] = _compute_final_coding_assessment(submissions)
    session.coding_challenge = state
    session.coding_submission = submissions[str(payload.question_index)]
    db.commit()
    return state


@ai_interview_router.post("/{interview_id}/coding/generate")
async def create_coding_challenge_for_interview(
    interview_id: int,
    language: str = "javascript",
    _auth=Depends(require_local_or_authenticated),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    session = (
        db.query(AIInterviewSession)
        .filter(AIInterviewSession.id == interview_id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="Interview not found.")
    challenge = await generate_coding_challenge(
        session.target_role, session.difficulty, language
    )
    session.coding_challenge = challenge
    db.commit()
    return challenge


@ai_interview_router.post("/{interview_id}/coding/submit")
async def submit_coding_challenge(
    interview_id: int,
    payload: CodingSubmitRequest,
    _auth=Depends(require_local_or_authenticated),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    session = (
        db.query(AIInterviewSession)
        .filter(AIInterviewSession.id == interview_id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="Interview not found.")
    challenge = session.coding_challenge or {
        "title": "Coding Challenge",
        "description": "",
    }
    result = await review_coding_submission(challenge, payload.code, payload.language)
    session.coding_submission = {
        "language": payload.language,
        "code": payload.code,
        "result": result,
        "submitted_at": datetime.utcnow().isoformat(),
    }
    db.commit()
    return session.coding_submission


@ai_interview_router.post("/{interview_id}/complete")
async def complete_interview(
    interview_id: int,
    elapsed_seconds: int = 0,
    _auth=Depends(require_local_or_authenticated),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    session = (
        db.query(AIInterviewSession)
        .filter(AIInterviewSession.id == interview_id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="Interview not found.")
    turns = (
        db.query(AIInterviewTurn)
        .filter(AIInterviewTurn.interview_id == interview_id)
        .order_by(AIInterviewTurn.id.asc())
        .all()
    )
    if session.status == "completed" and session.report:
        return {
            "interview": _serialize_session(session, include_turns=True),
            "report": session.report,
        }
    session.elapsed_seconds = max(
        session.elapsed_seconds, min(elapsed_seconds, session.duration_minutes * 60)
    )
    session.core_questions_asked = _answered_core(turns)
    report = await generate_interview_report(session, turns)
    session.status = "completed"
    session.completed_at = datetime.utcnow()
    session.report = report
    session.overall_score = report.get("overall_score")
    db.commit()
    db.refresh(session)
    return {
        "interview": _serialize_session(session, include_turns=True),
        "report": report,
    }


@ai_interview_router.get("/{interview_id}/evaluation")
@ai_interview_router.get("/{interview_id}/report")
async def get_interview_report(
    interview_id: int,
    _auth=Depends(require_local_or_authenticated),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    session = (
        db.query(AIInterviewSession)
        .filter(AIInterviewSession.id == interview_id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="Interview not found.")
    if not session.report:
        turns = (
            db.query(AIInterviewTurn)
            .filter(AIInterviewTurn.interview_id == interview_id)
            .order_by(AIInterviewTurn.id.asc())
            .all()
        )
        session.report = await generate_interview_report(session, turns)
        session.overall_score = session.report.get("overall_score")
        db.commit()
    return {
        "interview": _serialize_session(session, include_turns=True),
        "report": session.report,
    }


@ai_interview_router.delete("/{interview_id}")
def delete_interview(
    interview_id: int,
    _auth=Depends(require_local_or_authenticated),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    session = (
        db.query(AIInterviewSession)
        .filter(AIInterviewSession.id == interview_id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="Interview not found.")
    ai_orchestrator.pop_prepared_intro(interview_id)
    db.delete(session)
    db.commit()
    return {"status": "deleted"}


@ai_interview_ws_router.websocket("/ws/interviews/{interview_id}")
async def ai_interview_ws(websocket: WebSocket, interview_id: int) -> None:
    await websocket.accept()
    db = SessionLocal()
    session = (
        db.query(AIInterviewSession)
        .filter(AIInterviewSession.id == interview_id)
        .first()
    )
    if not session or session.status == "completed":
        await websocket.send_text(
            json.dumps({"type": "error", "message": "Interview session not found."})
        )
        await websocket.close()
        db.close()
        return

    cfg = db.query(AppSettingsModel).first()
    state: dict[str, Any] = {
        "ai_voice": cfg.tts_voice if cfg else settings.tts_voice,
        "speaking_speed": cfg.ai_speaking_speed if cfg else 1.0,
        "llm_model": cfg.llm_model if cfg else settings.default_llm_model,
        "whisper_model": cfg.whisper_model if cfg else settings.whisper_model,
        "muted": False,
        "paused": session.status == "paused",
        "ai_speaking": False,
        "active_turn_id": 0,
        "active_generation_id": "",
        "current_question": "",
        "current_turn_db_id": None,
        "turn_count_in_section": 0,
        "opening": False,
    }
    turn_manager = InterviewTurnManager()
    vad = AdaptiveSmartVAD(
        base_threshold=0.005,
        normal_silence_ms=1300,
        thinking_silence_ms=1600,
        max_hesitation_ms=2600,
        enable_inactivity_prompt=False,
        use_silero=True,
    )
    active_task: asyncio.Task | None = None

    async def _send_json(payload: dict[str, Any]) -> None:
        await websocket.send_text(json.dumps(payload))

    async def _emit_state(new_state: InterviewState) -> None:
        turn_manager.set_state(new_state)
        await _send_json(
            {
                "type": "state_change",
                "state": new_state.value,
                "lifecycle": {
                    "INITIALIZING": "PREPARING",
                    "SESSION_READY": "READY",
                    "GENERATING_FIRST_QUESTION": "INTRODUCTION",
                    "WAITING_FOR_CANDIDATE": "LISTENING",
                    "CANDIDATE_THINKING": "THINKING_PAUSE",
                    "GENERATING_NEXT_QUESTION": "GENERATING_FOLLOWUP",
                }.get(new_state.value, new_state.value),
                "status_label": STATUS_LABELS.get(new_state, ""),
            }
        )

    def _cancel_active_turn() -> int:
        state["active_turn_id"] += 1
        state["active_generation_id"] = uuid.uuid4().hex[:12]
        state["ai_speaking"] = False
        if active_task and not active_task.done():
            active_task.cancel()
        return state["active_turn_id"]

    async def _stream_ai_question(turn_id: int, **kwargs: Any) -> None:
        try:
            await _generate_question(turn_id, **kwargs)
        except Exception as exc:
            db.rollback()
            logging.error(
                "Interview %s turn %s failed (%s)",
                interview_id,
                turn_id,
                type(exc).__name__,
            )
            if turn_id == state["active_turn_id"]:
                state["ai_speaking"] = False
                await _emit_state(InterviewState.ERROR)
                await _send_json(
                    {
                        "type": "error",
                        "message": "Could not prepare the next spoken question. Retry or reconnect.",
                    }
                )

    async def _generate_question(
        turn_id: int,
        user_answer: str | None = None,
        duration_sec: float = 0.0,
        is_opening: bool = False,
    ) -> None:
        state["opening"] = is_opening
        gen_id = state["active_generation_id"]
        if (
            turn_id != state["active_turn_id"]
            or gen_id != state["active_generation_id"]
        ):
            return

        await _emit_state(
            InterviewState.GENERATING_FIRST_QUESTION
            if is_opening
            else InterviewState.GENERATING_NEXT_QUESTION
        )

        turns = (
            db.query(AIInterviewTurn)
            .filter(AIInterviewTurn.interview_id == interview_id)
            .order_by(AIInterviewTurn.id.asc())
            .all()
        )
        action = "MOVE_NEXT_QUESTION"
        is_follow_up = False
        if not is_opening and turns:
            current = next(
                (t for t in reversed(turns) if t.id == state["current_turn_db_id"]),
                None,
            )
            if current and user_answer and user_answer.strip():
                current.answer_text = user_answer.strip()
                current.duration_sec = duration_sec
            plan = session.interview_plan or {}
            sections = plan.get("sections", [])
            done = _answered_core(turns)
            session.core_questions_asked = done
            session.current_question_index = done
            boundary = 0
            for sec in sections:
                boundary += sec["planned_questions"]
                if done < boundary:
                    session.current_section_index = sec["index"]
                    break
            total = plan.get("total_core_questions", 12)
            action = decide(
                user_answer or "",
                current,
                done,
                total,
                session.current_section_index,
                session.duration_minutes * 60 - session.elapsed_seconds,
                turns,
            )
            is_follow_up = action.startswith("ASK_") or action == "CHANGE_DIFFICULTY"
            if is_follow_up:
                session.current_question_index = max(0, done - 1)
            db.commit()
            if action == "FINISH_INTERVIEW":
                state["paused"] = True
                await _emit_state(InterviewState.COMPLETED)
                await _send_json(
                    {"type": "plan_complete", "progress": _compute_progress(session)}
                )
                return

        sec_idx = min(
            len(INTERVIEW_SECTIONS) - 1, int(session.current_section_index or 0)
        )
        q_placeholder = AIInterviewTurn(
            interview_id=session.id,
            section_index=sec_idx,
            section_name=_compute_progress(session)["current_section_name"],
            question_index=int(session.current_question_index or 0),
            is_follow_up=is_follow_up,
            question_text="",
        )
        db.add(q_placeholder)
        db.commit()
        db.refresh(q_placeholder)
        question_id = q_placeholder.id

        # A single short model response is bounded by max_tokens. Never block
        # a producer on a full queue if the speech worker fails.
        phrase_queue: asyncio.Queue[str | None] = asyncio.Queue()
        total_bytes = chunks = 0

        async def _tts_worker() -> None:
            nonlocal total_bytes, chunks
            seq = 0
            while True:
                phrase = await phrase_queue.get()
                if (
                    phrase is None
                    or turn_id != state["active_turn_id"]
                    or gen_id != state["active_generation_id"]
                ):
                    break
                if seq == 0:
                    await _send_json({"type": "tts_started", "generation_id": gen_id})
                try:
                    wav_bytes, tts_engine, tts_ms = await asyncio.to_thread(
                        tts_service.synthesize_wav,
                        phrase,
                        state["speaking_speed"],
                        state["ai_voice"],
                    )
                except Exception as exc:
                    raise RuntimeError(f"TTS chunk {seq}: {exc}") from exc
                if (
                    turn_id != state["active_turn_id"]
                    or gen_id != state["active_generation_id"]
                ):
                    break
                if len(wav_bytes) <= 44:
                    raise RuntimeError(f"{tts_engine} returned empty audio")
                if seq == 0:
                    state["ai_speaking"] = True
                    await _emit_state(InterviewState.AI_SPEAKING)
                audio_dur, word_timings = compute_wav_duration_and_word_timings(
                    wav_bytes, phrase
                )
                binary = websocket.query_params.get("audio") == "binary"
                audio_b64 = (
                    None if binary else base64.b64encode(wav_bytes).decode("ascii")
                )
                chunk_id = f"{gen_id}:{seq}"
                await _send_json(
                    {
                        "type": "ai_audio_chunk",
                        "sessionId": session.id,
                        "session_id": session.id,
                        "questionId": question_id,
                        "turn_id": turn_id,
                        "generationId": gen_id,
                        "generation_id": gen_id,
                        "chunkId": chunk_id,
                        "audio_chunk_id": chunk_id,
                        "seq": seq,
                        "text": phrase,
                        "audioDuration": audio_dur,
                        "wordTimings": word_timings,
                        "audio_base64": audio_b64,
                        "audio_bytes": len(wav_bytes),
                        "progress": _compute_progress(session) if seq == 0 else None,
                        "tts_engine": tts_engine,
                        "tts_ms": tts_ms,
                    }
                )
                if binary:
                    await websocket.send_bytes(wav_bytes)
                total_bytes += len(wav_bytes)
                seq += 1
                chunks = seq
                logging.getLogger("uvicorn.error").info(
                    "Interview %s %s chunk %s: %s bytes in %s ms",
                    interview_id,
                    tts_engine,
                    seq,
                    len(wav_bytes),
                    tts_ms,
                )

        tts_task = asyncio.create_task(_tts_worker())
        full_reply = ""
        phrase_buf = ""
        first_phrase_emitted = False

        async def _consume_llm() -> None:
            nonlocal full_reply, phrase_buf, first_phrase_emitted
            messages = [
                {
                    "role": "system",
                    "content": build_interviewer_prompt(
                        session, turns, is_opening=False
                    )
                    + (
                        "\nProbe one specific detail of their last answer."
                        if is_follow_up
                        else "\nAsk a fresh core question in the active section."
                    ),
                }
            ]
            messages.append(candidate_message(session))
            planned = (session.interview_plan or {}).get("questions", [])
            index = session.current_question_index
            if index < len(planned):
                spec = planned[index]
                messages.append(
                    {
                        "role": "user",
                        "content": "Planning data only. "
                        + json.dumps(
                            {k: spec[k] for k in ("competency", "purpose", "evidence")}
                        ),
                    }
                )
            messages[0]["content"] += (
                "\nDecision: "
                + action
                + ". "
                + {
                    "ASK_CLARIFICATION": "Clarify the ambiguous point.",
                    "ASK_SCENARIO": "Change one constraint in the last example.",
                    "ASK_TRADEOFF": "Probe a trade-off in their choice.",
                    "ASK_EXAMPLE": "Ask for a concrete example.",
                    "CHANGE_DIFFICULTY": "Increase problem complexity with a realistic failure scenario.",
                    "MOVE_NEXT_SECTION": "Switch to the planned section now.",
                }.get(action, "")
            )
            for t in turns[-6:]:
                if t.question_text:
                    messages.append({"role": "assistant", "content": t.question_text})
                    if t.answer_text:
                        messages.append({"role": "user", "content": t.answer_text})
            if user_answer and messages[-1]["role"] != "user":
                messages.append({"role": "user", "content": user_answer})
            messages[0]["content"] += (
                "\nUse at most 22 words. No commentary. Never join unrelated facts. Ask only one direct question. Do not state or calculate candidate tenure, dates or quantities. No preamble."
            )
            for attempt in range(2):
                full_reply = ""
                async for token in ollama_client.stream_chat(
                    messages=messages,
                    model=state["llm_model"],
                    temperature=0.55,
                    max_tokens=120,
                ):
                    if (
                        turn_id != state["active_turn_id"]
                        or gen_id != state["active_generation_id"]
                    ):
                        raise asyncio.CancelledError()
                    full_reply += token
                    if "?" in full_reply:
                        full_reply = full_reply.split("?")[0].strip() + "?"
                        break
                if _grounded_question(full_reply, turns):
                    break
                messages[0]["content"] += (
                    "\nUse a different angle. Avoid numbers. End with a question mark."
                )
            else:
                raise RuntimeError(
                    "Unable to generate a distinct question without numerical assumptions. Retry the question."
                )
            phrase_buf = full_reply
            while phrase_buf:
                speakable, phrase_buf = _pop_speakable_phrase(
                    phrase_buf, is_first=not first_phrase_emitted
                )
                if not speakable:
                    break
                first_phrase_emitted = True
                await phrase_queue.put(speakable)

        try:
            if is_opening:
                name = (
                    session.candidate_name.split()[0]
                    if session.candidate_name.strip()
                    else "there"
                )
                greeting = f"Hello {name}. Welcome to your {session.interview_type}."
                question = f"For the {session.target_role} position, could you introduce yourself and describe your recent experience?"
                full_reply = f"{greeting} {question}"
                await _send_json(
                    {
                        "type": "opening_question",
                        "question_text": full_reply,
                        "generation_id": gen_id,
                    }
                )
                await phrase_queue.put(greeting)
                await phrase_queue.put(question)
            else:
                await asyncio.wait_for(_consume_llm(), timeout=30.0)
                if not full_reply.strip():
                    raise RuntimeError("Ollama returned no question text")
                if phrase_buf.strip():
                    await phrase_queue.put(phrase_buf.strip())
            await phrase_queue.put(None)
            await tts_task
        except (Exception, asyncio.CancelledError):
            tts_task.cancel()
            await asyncio.gather(tts_task, return_exceptions=True)
            db.delete(q_placeholder)
            db.commit()
            raise

        full_reply = full_reply.strip()
        if turn_id != state["active_turn_id"] or not full_reply:
            db.delete(q_placeholder)
            db.commit()
            return

        q_placeholder.question_text = full_reply
        db.commit()
        state["current_question"] = full_reply
        state["current_turn_db_id"] = q_placeholder.id
        turn_manager.start_new_question(q_placeholder.id)

        await _send_json(
            {
                "type": "ai_complete",
                "audio_bytes": total_bytes,
                "chunks": chunks,
                "turn_id": turn_id,
                "generation_id": gen_id,
                "questionId": q_placeholder.id,
                "question_text": full_reply,
                "is_follow_up": is_follow_up,
                "progress": _compute_progress(session),
            }
        )

    call_key = ""
    try:
        await _send_json(
            {
                "type": "ready",
                "lifecycle": "READY",
                "progress": _compute_progress(session),
            }
        )
        await _emit_state(InterviewState.SESSION_READY)
        call_key = f"interview:{interview_id}:{uuid.uuid4().hex}"
        model_manager.register_call_session(call_key)

        # Start opening greeting automatically if no valid turns exist yet
        existing_turns = (
            db.query(AIInterviewTurn)
            .filter(
                AIInterviewTurn.interview_id == interview_id,
                AIInterviewTurn.question_text != "",
            )
            .count()
        )
        if existing_turns == 0:
            prepared = ai_orchestrator.pop_prepared_intro(interview_id)
            if prepared and prepared.get("audio_base64"):
                await _emit_state(InterviewState.GENERATING_FIRST_QUESTION)
                tid = _cancel_active_turn()
                gen_id = state["active_generation_id"]
                sec_idx = min(
                    len(INTERVIEW_SECTIONS) - 1, int(session.current_section_index or 0)
                )
                new_turn = AIInterviewTurn(
                    interview_id=session.id,
                    section_index=sec_idx,
                    section_name=_compute_progress(session)["current_section_name"],
                    question_index=0,
                    is_follow_up=False,
                    question_text=prepared["text"],
                )
                db.add(new_turn)
                db.commit()
                db.refresh(new_turn)
                state["current_question"] = prepared["text"]
                state["current_turn_db_id"] = new_turn.id
                turn_manager.start_new_question(new_turn.id)
                state["opening"] = True
                state["ai_speaking"] = True
                await _emit_state(InterviewState.AI_SPEAKING)
                chunk_id = f"{gen_id}:0"
                await _send_json(
                    {
                        "type": "ai_audio_chunk",
                        "sessionId": session.id,
                        "session_id": session.id,
                        "questionId": new_turn.id,
                        "turn_id": tid,
                        "generationId": gen_id,
                        "generation_id": gen_id,
                        "chunkId": chunk_id,
                        "audio_chunk_id": chunk_id,
                        "seq": 0,
                        "text": prepared["text"],
                        "audioDuration": prepared["audio_duration"],
                        "wordTimings": prepared["word_timings"],
                        "audio_base64": prepared["audio_base64"],
                        "tts_engine": prepared["tts_engine"],
                        "tts_ms": prepared["tts_ms"],
                        "prepared": True,
                    }
                )
                await _send_json(
                    {
                        "type": "ai_complete",
                        "turn_id": tid,
                        "generation_id": gen_id,
                        "questionId": new_turn.id,
                        "question_text": prepared["text"],
                        "is_follow_up": False,
                        "progress": _compute_progress(session),
                    }
                )
            else:
                tid = _cancel_active_turn()
                active_task = asyncio.create_task(
                    _stream_ai_question(tid, is_opening=True)
                )
        else:
            last_turn = (
                db.query(AIInterviewTurn)
                .filter(
                    AIInterviewTurn.interview_id == interview_id,
                    AIInterviewTurn.question_text != "",
                )
                .order_by(AIInterviewTurn.id.desc())
                .first()
            )
            if last_turn:
                state["current_question"] = last_turn.question_text
                state["current_turn_db_id"] = last_turn.id
                turn_manager.start_new_question(last_turn.id)
                if last_turn.answer_text:
                    tid = _cancel_active_turn()
                    active_task = asyncio.create_task(_stream_ai_question(tid))
                else:
                    state["opening"] = True
                    await _send_json(
                        {
                            "type": "resume_question",
                            "question_text": last_turn.question_text,
                            "progress": _compute_progress(session),
                        }
                    )
                await _emit_state(InterviewState.WAITING_FOR_CANDIDATE)

        while True:
            msg = await websocket.receive()
            if msg.get("type") == "websocket.disconnect":
                break

            if "text" in msg and msg["text"]:
                data = json.loads(msg["text"])
                mtype = data.get("type")

                if mtype == "mute":
                    state["muted"] = True
                    vad.reset_all()
                elif mtype == "unmute":
                    state["muted"] = False
                elif mtype == "pause":
                    state["paused"] = True
                    vad.reset_all()
                    _cancel_active_turn()
                elif mtype == "resume":
                    state["paused"] = False
                elif mtype == "sync_timer":
                    session.elapsed_seconds = min(
                        session.duration_minutes * 60,
                        max(
                            session.elapsed_seconds,
                            int(data.get("elapsed_seconds", session.elapsed_seconds)),
                        ),
                    )
                    db.commit()
                elif mtype == "repeat_question" and state["current_question"]:
                    tid = _cancel_active_turn()
                    gen_id = state["active_generation_id"]
                    state["ai_speaking"] = True
                    wav_bytes, tts_engine, tts_ms = await asyncio.to_thread(
                        tts_service.synthesize_wav,
                        state["current_question"],
                        state["speaking_speed"],
                        state["ai_voice"],
                    )
                    duration, words = compute_wav_duration_and_word_timings(
                        wav_bytes, state["current_question"]
                    )
                    await _emit_state(InterviewState.AI_SPEAKING)
                    await _send_json(
                        {
                            "type": "ai_audio_chunk",
                            "generationId": gen_id,
                            "questionId": state["current_turn_db_id"],
                            "audioDuration": duration,
                            "wordTimings": words,
                            "session_id": session.id,
                            "turn_id": tid,
                            "generation_id": gen_id,
                            "audio_chunk_id": f"{gen_id}:0",
                            "seq": 0,
                            "text": state["current_question"],
                            "audio_base64": base64.b64encode(wav_bytes).decode("ascii")
                            if wav_bytes
                            else "",
                            "tts_engine": tts_engine,
                            "tts_ms": tts_ms,
                        }
                    )
                    await _send_json(
                        {
                            "type": "ai_complete",
                            "question_text": state["current_question"],
                            "generation_id": gen_id,
                            "turn_id": tid,
                            "chunks": 1,
                            "audio_bytes": len(wav_bytes),
                        }
                    )
                elif mtype == "retry_question" and not state["ai_speaking"]:
                    tid = _cancel_active_turn()
                    is_open = not bool(state["current_question"])
                    active_task = asyncio.create_task(
                        _stream_ai_question(tid, is_opening=is_open)
                    )
                elif mtype == "barge_in":
                    tid = _cancel_active_turn()
                    await _send_json({"type": "barge_in_ack", "turn_id": tid})
                    await _send_json({"type": "status", "status": "listening"})
                elif mtype == "ai_playback_ended":
                    if (
                        data.get("generation_id", state["active_generation_id"])
                        != state["active_generation_id"]
                    ):
                        continue
                    if active_task and not active_task.done():
                        continue
                    state["opening"] = False
                    state["ai_speaking"] = False
                    await _emit_state(InterviewState.WAITING_FOR_CANDIDATE)
                elif mtype == "text_turn" and not (
                    active_task and not active_task.done()
                ):
                    text = str(data.get("text", "")).strip()
                    if (
                        text
                        and not state["paused"]
                        and not state["opening"]
                        and not state["ai_speaking"]
                        and state["current_turn_db_id"]
                        and not is_thought_incomplete(text)[0]
                    ):
                        tid = _cancel_active_turn()
                        active_task = asyncio.create_task(
                            _stream_ai_question(tid, user_answer=text, duration_sec=3.0)
                        )

            elif "bytes" in msg and msg["bytes"]:
                if state["muted"] or state["paused"]:
                    continue
                if state["opening"]:
                    continue
                cleaned_pcm = noise_suppression_service.process_pcm16(
                    msg["bytes"], vad.noise_floor
                )
                if state["ai_speaking"]:
                    vad_res = vad.process_chunk(cleaned_pcm, ai_speaking=True)
                    if (
                        vad_res["speech_started"]
                        and turn_manager.first_question_delivered
                    ):
                        tid = _cancel_active_turn()
                        await _send_json({"type": "barge_in_ack", "turn_id": tid})
                        await _emit_state(InterviewState.CANDIDATE_SPEAKING)
                    continue
                if not turn_manager.can_accept_candidate_audio():
                    # Ignore microphone noise during startup / before Question 1 is delivered
                    continue

                vad_res = vad.process_chunk(cleaned_pcm, ai_speaking=False)
                if vad_res["is_speech"]:
                    # If candidate resumes speaking while finalizing/generating, cancel pending AI response!
                    if turn_manager.state in (
                        InterviewState.FINALIZING_ANSWER,
                        InterviewState.ANALYZING_ANSWER,
                        InterviewState.GENERATING_NEXT_QUESTION,
                    ):
                        _cancel_active_turn()
                        current = db.get(AIInterviewTurn, state["current_turn_db_id"])
                        if current and current.answer_text:
                            current.answer_text = ""
                            session.current_section_index = current.section_index
                            session.current_question_index = current.question_index
                            session.core_questions_asked = _answered_core(session.turns)
                            db.commit()
                        await _send_json(
                            {"type": "barge_in_ack", "turn_id": state["active_turn_id"]}
                        )
                    prev_state = turn_manager.state
                    turn_manager.on_active_speech_frame(20.0)
                    if prev_state != turn_manager.state:
                        await _emit_state(turn_manager.state)
                else:
                    if vad_res["utterance"]:
                        stt_res = await asyncio.to_thread(
                            stt_service.transcribe_pcm16,
                            vad_res["utterance"],
                            16000,
                            state["whisper_model"],
                        )
                        logging.getLogger("uvicorn.error").info(
                            "Interview %s Whisper %s s in %s ms",
                            interview_id,
                            stt_res["duration_sec"],
                            stt_res["latency_ms"],
                        )
                        seg_text = stt_res.get("text", "").strip()
                        if seg_text:
                            turn_manager.on_speech_segment(
                                vad_res["utterance"], stt_res["duration_sec"] * 1000.0
                            )
                            turn_manager.answer.partial_transcript = (
                                merge_transcript_segments(
                                    turn_manager.answer.partial_transcript, seg_text
                                )
                            )
                            if is_explicit_completion(
                                turn_manager.answer.partial_transcript
                            ):
                                turn_manager.answer.final_transcript = (
                                    turn_manager.answer.partial_transcript
                                )
                                turn_manager.answer.is_answer_complete = True
                                await _emit_state(InterviewState.ANALYZING_ANSWER)
                                tid = _cancel_active_turn()
                                active_task = asyncio.create_task(
                                    _stream_ai_question(
                                        tid,
                                        user_answer=turn_manager.answer.final_transcript,
                                        duration_sec=turn_manager.answer.speech_duration_ms
                                        / 1000.0,
                                    )
                                )
                                continue

                    previous = turn_manager.state
                    action = turn_manager.on_silence_frame(20.0)
                    if (
                        action in ("evaluate", "finalize")
                        and turn_manager.answer.partial_transcript.strip()
                    ):
                        incomplete, _ = is_thought_incomplete(
                            turn_manager.answer.partial_transcript
                        )
                        if not incomplete or is_explicit_completion(
                            turn_manager.answer.partial_transcript
                        ):
                            turn_manager.answer.final_transcript = (
                                turn_manager.answer.partial_transcript.strip()
                            )
                            turn_manager.answer.is_answer_complete = True
                            await _emit_state(InterviewState.FINALIZING_ANSWER)
                            await _emit_state(InterviewState.ANALYZING_ANSWER)
                            tid = _cancel_active_turn()
                            active_task = asyncio.create_task(
                                _stream_ai_question(
                                    tid,
                                    user_answer=turn_manager.answer.final_transcript,
                                    duration_sec=turn_manager.answer.speech_duration_ms
                                    / 1000.0,
                                )
                            )
                    elif (
                        turn_manager.state == InterviewState.CANDIDATE_THINKING
                        and previous != turn_manager.state
                    ):
                        await _emit_state(InterviewState.CANDIDATE_THINKING)
    except WebSocketDisconnect:
        pass
    finally:
        model_manager.unregister_call_session(call_key)
        _cancel_active_turn()
        if active_task:
            await asyncio.gather(active_task, return_exceptions=True)
        db.commit()
        db.close()
