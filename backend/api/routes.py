"""REST API routes for FlexSpeak AI."""

from __future__ import annotations

import base64
from datetime import date, datetime
from typing import Any

import psutil
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import Response
from sqlalchemy import desc
from sqlalchemy.orm import Session

from backend.ai.grammar_engine import analyze_grammar
from backend.ai.ollama_client import ollama_client
from backend.analytics.fluency import analyze_fluency
from backend.api.schemas import (
    AssessmentRequest,
    ChatTurnRequest,
    GrammarAnalyzeRequest,
    MemoryFactCreateRequest,
    ProfileUpdateRequest,
    SettingsUpdateRequest,
    TTSSpeakRequest,
    VocabCreateRequest,
    VocabReviewRequest,
    VocabSentenceRequest,
)
from backend.core.config import settings
from backend.database.db import get_db
from backend.database.models import (
    AppSettingsModel,
    ConversationMessage,
    ConversationSession,
    DailyActivity,
    InterviewContext,
    LearningRoadmapItem,
    MemoryFact,
    MistakeRecord,
    PronunciationAttempt,
    UserProfile,
    VocabularyItem,
)
from backend.memory.memory_service import (
    build_relevant_memory_context,
    export_all_memory,
    store_memory_fact,
)
from backend.pronunciation.pronunciation_service import (
    PRONUNCIATION_DRILLS,
    evaluate_pronunciation_from_audio,
)
from backend.prompts.coach_prompts import build_coach_system_prompt
from backend.services.curriculum_service import (
    PRACTICE_SCENARIOS,
    get_daily_plan_schedule,
    update_spaced_repetition,
)
from backend.services.hardware import detect_hardware, recommend_models
from backend.services.interview_service import (
    extract_text_from_pdf_bytes,
    generate_interview_questions,
)
from backend.services.report_service import (
    export_report_csv,
    export_report_pdf,
    get_dashboard_analytics,
)
from backend.speech.stt_service import stt_service
from backend.speech.tts_service import tts_service

router = APIRouter(prefix="/api")


def _get_or_create_daily_activity(db: Session) -> DailyActivity:
    today = date.today()
    act = db.query(DailyActivity).filter(DailyActivity.activity_date == today).first()
    if not act:
        act = DailyActivity(activity_date=today)
        db.add(act)
        db.commit()
        db.refresh(act)
    return act


@router.get("/health")
async def health_check(db: Session = Depends(get_db)) -> dict[str, Any]:
    specs = detect_hardware(str(settings.data_dir))
    rec = recommend_models(specs)
    ollama = await ollama_client.health()
    mem = psutil.virtual_memory()
    app_cfg = db.query(AppSettingsModel).first()

    return {
        "status": "ok",
        "backend": "running",
        "ollama": ollama,
        "stt": stt_service.status,
        "tts": tts_service.status,
        "hardware": rec["hardware"],
        "recommended_models": rec["recommendations"],
        "active_settings": {
            "llm_model": app_cfg.llm_model if app_cfg else settings.default_llm_model,
            "whisper_model": app_cfg.whisper_model if app_cfg else settings.whisper_model,
        },
        "memory_usage_pct": mem.percent,
    }


@router.get("/hardware")
async def hardware_info() -> dict[str, Any]:
    specs = detect_hardware(str(settings.data_dir))
    return recommend_models(specs)


@router.get("/settings")
def get_settings(db: Session = Depends(get_db)) -> dict[str, Any]:
    cfg = db.query(AppSettingsModel).first()
    if not cfg:
        cfg = AppSettingsModel(id=1)
        db.add(cfg)
        db.commit()
        db.refresh(cfg)
    return {
        "llm_model": cfg.llm_model,
        "whisper_model": cfg.whisper_model,
        "tts_engine": cfg.tts_engine,
        "tts_voice": cfg.tts_voice,
        "ai_speaking_speed": cfg.ai_speaking_speed,
        "correction_mode": cfg.correction_mode,
        "difficulty_level": cfg.difficulty_level,
        "show_hindi_explanations": cfg.show_hindi_explanations,
        "silence_detection_ms": cfg.silence_detection_ms,
        "save_audio_recordings": cfg.save_audio_recordings,
        "hardware_acceleration": cfg.hardware_acceleration,
        "theme": cfg.theme,
        "selected_mic_id": cfg.selected_mic_id,
        "selected_speaker_id": cfg.selected_speaker_id,
    }


@router.put("/settings")
def update_settings(payload: SettingsUpdateRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    cfg = db.query(AppSettingsModel).first()
    if not cfg:
        cfg = AppSettingsModel(id=1)
        db.add(cfg)
    for field, val in payload.model_dump(exclude_none=True).items():
        setattr(cfg, field, val)
    db.commit()
    db.refresh(cfg)
    return get_settings(db)


@router.get("/profile")
def get_profile(db: Session = Depends(get_db)) -> dict[str, Any]:
    profile = db.query(UserProfile).first()
    if not profile:
        profile = UserProfile(id=1)
        db.add(profile)
        db.commit()
        db.refresh(profile)
    return {
        "name": profile.name,
        "native_language": profile.native_language,
        "profession": profile.profession,
        "estimated_cefr": profile.estimated_cefr,
        "cefr_note": profile.cefr_note,
        "learning_goals": profile.learning_goals,
        "daily_goal_minutes": profile.daily_goal_minutes,
        "self_reported_confidence": profile.self_reported_confidence,
    }


@router.put("/profile")
def update_profile(payload: ProfileUpdateRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    profile = db.query(UserProfile).first()
    if not profile:
        profile = UserProfile(id=1)
        db.add(profile)
    for field, val in payload.model_dump(exclude_none=True).items():
        setattr(profile, field, val)
    db.commit()
    db.refresh(profile)
    return get_profile(db)


@router.post("/assessment")
async def run_initial_assessment(payload: AssessmentRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    profile = db.query(UserProfile).first()
    cfg = db.query(AppSettingsModel).first()
    model = cfg.llm_model if cfg else settings.default_llm_model

    combined = f"{payload.intro_sample}\n{payload.grammar_sample}".strip()
    fluency = analyze_fluency(combined, duration_seconds=max(5.0, len(combined.split()) / 2.0))
    grammar = await analyze_grammar(payload.intro_sample, model=model, include_hindi=True)

    word_count = fluency["word_count"]
    diversity = fluency["vocab_diversity"]
    if word_count >= 45 and diversity >= 0.65 and not grammar["has_errors"]:
        cefr = "B2"
    elif word_count >= 25 and diversity >= 0.55:
        cefr = "B1"
    elif word_count >= 12:
        cefr = "A2"
    else:
        cefr = "A1"

    if profile:
        profile.estimated_cefr = cefr
        profile.self_reported_confidence = payload.self_reported_confidence
        profile.cefr_note = "Informal estimate based on initial writing/speaking sample (not an official CEFR exam)."
        db.commit()

    return {
        "estimated_cefr": cefr,
        "disclaimer": "Informal estimate based on your sample. We will adapt lessons dynamically as you practice.",
        "fluency_indicators": fluency,
        "grammar_feedback": grammar,
    }


@router.post("/chat/turn")
async def chat_turn(payload: ChatTurnRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    cfg = db.query(AppSettingsModel).first()
    profile = db.query(UserProfile).first()
    model = cfg.llm_model if cfg else settings.default_llm_model
    show_hindi = cfg.show_hindi_explanations if cfg else True
    cefr = profile.estimated_cefr if profile else "B1"

    session: ConversationSession | None = None
    if payload.session_id:
        session = db.query(ConversationSession).filter(ConversationSession.id == payload.session_id).first()
    if not session:
        session = ConversationSession(
            mode=payload.mode,
            topic=payload.topic,
            correction_mode=payload.correction_mode,
        )
        db.add(session)
        db.commit()
        db.refresh(session)

    memory_ctx = await build_relevant_memory_context(db, payload.message, model=model)
    sys_prompt = build_coach_system_prompt(
        mode=payload.mode,
        topic=payload.topic,
        correction_mode=payload.correction_mode,
        cefr_level=cefr,
        show_hindi=show_hindi,
        memory_context=memory_ctx,
    )

    history = (
        db.query(ConversationMessage)
        .filter(ConversationMessage.session_id == session.id)
        .order_by(ConversationMessage.id)
        .limit(12)
        .all()
    )
    messages = [{"role": "system", "content": sys_prompt}]
    for h in history:
        messages.append({"role": h.role, "content": h.content})
    messages.append({"role": "user", "content": payload.message})

    try:
        ai_reply, llm_latency_ms = await ollama_client.chat(messages=messages, model=model, temperature=0.65)
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Local Ollama service unavailable ({ollama_client.base_url}). Start Ollama and ensure '{model}' is pulled. Error: {exc}",
        ) from exc

    fluency = analyze_fluency(payload.message, duration_seconds=payload.duration_seconds)

    grammar_result = None
    if payload.correction_mode in ("instant", "strict"):
        grammar_result = await analyze_grammar(payload.message, model=model, include_hindi=show_hindi)
        if grammar_result.get("has_errors"):
            existing_mistake = (
                db.query(MistakeRecord)
                .filter(MistakeRecord.original_sentence == payload.message.strip())
                .first()
            )
            if existing_mistake:
                existing_mistake.occurrences += 1
                existing_mistake.last_seen_at = datetime.utcnow()
            else:
                db.add(
                    MistakeRecord(
                        session_id=session.id,
                        category=grammar_result.get("category", "grammar"),
                        original_sentence=payload.message.strip(),
                        corrected_sentence=grammar_result["corrected"],
                        professional_sentence=grammar_result.get("professional"),
                        explanation_en=grammar_result.get("explanation_en", ""),
                        explanation_hi=grammar_result.get("explanation_hi", ""),
                    )
                )

    user_msg = ConversationMessage(
        session_id=session.id,
        role="user",
        content=payload.message,
        corrected_text=grammar_result["corrected"] if grammar_result else None,
        professional_text=grammar_result["professional"] if grammar_result else None,
        hindi_explanation=grammar_result["explanation_hi"] if grammar_result else None,
        wpm=fluency["wpm"] or None,
        filler_count=fluency["filler_count"],
    )
    db.add(user_msg)

    audio_b64 = None
    tts_latency_ms = None
    if payload.include_audio:
        wav_bytes, _engine, tts_latency_ms = tts_service.synthesize_wav(
            ai_reply, speed=cfg.ai_speaking_speed if cfg else 1.0, voice=cfg.tts_voice if cfg else None
        )
        if wav_bytes:
            audio_b64 = base64.b64encode(wav_bytes).decode("ascii")

    ai_msg = ConversationMessage(
        session_id=session.id,
        role="assistant",
        content=ai_reply,
        llm_latency_ms=llm_latency_ms,
        tts_latency_ms=tts_latency_ms,
    )
    db.add(ai_msg)

    session.user_words_count += fluency["word_count"]
    session.filler_words_count += fluency["filler_count"]
    session.duration_seconds += int(round(payload.duration_seconds))
    if fluency["wpm"] > 0:
        session.avg_wpm = fluency["wpm"]

    act = _get_or_create_daily_activity(db)
    act.speaking_seconds += int(round(payload.duration_seconds))
    act.words_spoken += fluency["word_count"]
    act.filler_words += fluency["filler_count"]
    if grammar_result and grammar_result.get("llm_available", True):
        act.grammar_checks += 1
        if not grammar_result.get("has_errors"):
            act.grammar_clean += 1

    db.commit()

    return {
        "session_id": session.id,
        "reply": ai_reply,
        "grammar": grammar_result,
        "fluency": fluency,
        "latency": {"llm_ms": llm_latency_ms, "tts_ms": tts_latency_ms},
        "audio_base64": audio_b64,
    }


@router.post("/grammar/analyze")
async def grammar_analyze(payload: GrammarAnalyzeRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    cfg = db.query(AppSettingsModel).first()
    model = cfg.llm_model if cfg else settings.default_llm_model
    res = await analyze_grammar(payload.sentence, model=model, include_hindi=payload.include_hindi)
    if res.get("has_errors") and res.get("llm_available"):
        db.add(
            MistakeRecord(
                category=res.get("category", "grammar"),
                original_sentence=payload.sentence.strip(),
                corrected_sentence=res["corrected"],
                professional_sentence=res.get("professional"),
                explanation_en=res.get("explanation_en", ""),
                explanation_hi=res.get("explanation_hi", ""),
            )
        )
        act = _get_or_create_daily_activity(db)
        act.grammar_checks += 1
        db.commit()
    elif res.get("llm_available"):
        act = _get_or_create_daily_activity(db)
        act.grammar_checks += 1
        act.grammar_clean += 1
        db.commit()
    return res


@router.get("/practice/scenarios")
def get_practice_scenarios() -> dict[str, Any]:
    return PRACTICE_SCENARIOS


@router.get("/pronunciation/drills")
def get_pronunciation_drills() -> list[dict[str, Any]]:
    return PRONUNCIATION_DRILLS


@router.post("/pronunciation/reference-audio")
def pronunciation_reference_audio(payload: TTSSpeakRequest, db: Session = Depends(get_db)) -> Response:
    cfg = db.query(AppSettingsModel).first()
    wav_bytes, _engine, _ms = tts_service.synthesize_wav(
        payload.text, speed=payload.speed or (cfg.ai_speaking_speed if cfg else 1.0)
    )
    if not wav_bytes:
        raise HTTPException(status_code=500, detail="TTS synthesis failed.")
    return Response(content=wav_bytes, media_type="audio/wav")


@router.post("/pronunciation/evaluate")
async def evaluate_pronunciation(
    target_text: str = Form(...),
    focus_area: str = Form("general"),
    audio: UploadFile = File(...),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    wav_bytes = await audio.read()
    if not wav_bytes:
        raise HTTPException(status_code=400, detail="Empty audio recording.")

    cfg = db.query(AppSettingsModel).first()
    whisper_model = cfg.whisper_model if cfg else settings.whisper_model
    stt_res = stt_service.transcribe_wav_bytes(wav_bytes, model_name=whisper_model)
    evaluation = evaluate_pronunciation_from_audio(target_text, stt_res)

    db.add(
        PronunciationAttempt(
            target_text=target_text,
            focus_area=focus_area,
            transcript=evaluation["transcript"],
            avg_confidence=evaluation["avg_recognition_confidence"],
            speech_rate_wpm=evaluation["speech_rate_wpm"],
            duration_sec=evaluation["duration_sec"],
            uncertain_words=evaluation["uncertain_words"],
            feedback=evaluation["feedback"],
        )
    )
    act = _get_or_create_daily_activity(db)
    act.speaking_seconds += int(round(evaluation["duration_sec"]))
    act.pronunciation_done = True
    db.commit()

    return evaluation


@router.post("/tts/speak")
def tts_speak(payload: TTSSpeakRequest, db: Session = Depends(get_db)) -> Response:
    cfg = db.query(AppSettingsModel).first()
    wav_bytes, _engine, _ms = tts_service.synthesize_wav(
        payload.text, speed=payload.speed or (cfg.ai_speaking_speed if cfg else 1.0), voice=payload.voice
    )
    if not wav_bytes:
        raise HTTPException(status_code=500, detail="Unable to synthesize speech.")
    return Response(content=wav_bytes, media_type="audio/wav")


@router.get("/vocabulary")
def list_vocabulary(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    items = db.query(VocabularyItem).order_by(VocabularyItem.next_review_at).all()
    return [
        {
            "id": i.id,
            "word": i.word,
            "category": i.category,
            "hindi_meaning": i.hindi_meaning,
            "english_definition": i.english_definition,
            "example_sentence": i.example_sentence,
            "synonyms": i.synonyms,
            "antonyms": i.antonyms,
            "user_sentence": i.user_sentence,
            "status": i.status,
            "saved": i.saved,
            "interval_days": i.interval_days,
            "review_count": i.review_count,
            "next_review_at": i.next_review_at.isoformat(),
        }
        for i in items
    ]


@router.post("/vocabulary")
def create_vocabulary(payload: VocabCreateRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    existing = db.query(VocabularyItem).filter(VocabularyItem.word.ilike(payload.word.strip())).first()
    if existing:
        raise HTTPException(status_code=409, detail="Word already exists in your vocabulary.")
    item = VocabularyItem(
        word=payload.word.strip(),
        category=payload.category,
        hindi_meaning=payload.hindi_meaning,
        english_definition=payload.english_definition,
        example_sentence=payload.example_sentence,
        saved=True,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return {"id": item.id, "word": item.word}


@router.post("/vocabulary/{item_id}/review")
def review_vocabulary(item_id: int, payload: VocabReviewRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    item = db.query(VocabularyItem).filter(VocabularyItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Vocabulary item not found.")
    update_spaced_repetition(item, payload.quality)
    act = _get_or_create_daily_activity(db)
    act.vocab_grammar_done = True
    db.commit()
    return {"id": item.id, "status": item.status, "interval_days": item.interval_days}


@router.post("/vocabulary/{item_id}/sentence")
async def check_vocab_sentence(
    item_id: int, payload: VocabSentenceRequest, db: Session = Depends(get_db)
) -> dict[str, Any]:
    item = db.query(VocabularyItem).filter(VocabularyItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Vocabulary item not found.")
    item.user_sentence = payload.sentence.strip()
    db.commit()
    cfg = db.query(AppSettingsModel).first()
    grammar = await analyze_grammar(payload.sentence, model=cfg.llm_model if cfg else None)
    return {"saved": True, "grammar": grammar}


@router.post("/vocabulary/{item_id}/toggle-save")
def toggle_save_vocab(item_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    item = db.query(VocabularyItem).filter(VocabularyItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Vocabulary item not found.")
    item.saved = not item.saved
    db.commit()
    return {"id": item.id, "saved": item.saved}


@router.get("/mistakes")
def list_mistakes(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    rows = db.query(MistakeRecord).order_by(desc(MistakeRecord.last_seen_at)).all()
    return [
        {
            "id": r.id,
            "category": r.category,
            "original_sentence": r.original_sentence,
            "corrected_sentence": r.corrected_sentence,
            "professional_sentence": r.professional_sentence,
            "explanation_en": r.explanation_en,
            "explanation_hi": r.explanation_hi,
            "occurrences": r.occurrences,
            "mastered": r.mastered,
            "last_seen_at": r.last_seen_at.isoformat(),
        }
        for r in rows
    ]


@router.post("/mistakes/{mistake_id}/master")
def toggle_mistake_mastered(mistake_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    r = db.query(MistakeRecord).filter(MistakeRecord.id == mistake_id).first()
    if not r:
        raise HTTPException(status_code=404, detail="Mistake not found.")
    r.mastered = not r.mastered
    db.commit()
    return {"id": r.id, "mastered": r.mastered}


@router.delete("/mistakes/{mistake_id}")
def delete_mistake(mistake_id: int, db: Session = Depends(get_db)) -> dict[str, bool]:
    r = db.query(MistakeRecord).filter(MistakeRecord.id == mistake_id).first()
    if not r:
        raise HTTPException(status_code=404, detail="Mistake not found.")
    db.delete(r)
    db.commit()
    return {"deleted": True}


@router.get("/roadmap")
def get_roadmap(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    items = db.query(LearningRoadmapItem).order_by(LearningRoadmapItem.day_number).all()
    return [
        {
            "id": i.id,
            "day_number": i.day_number,
            "phase": i.phase,
            "title": i.title,
            "focus_area": i.focus_area,
            "description": i.description,
            "completed": i.completed,
        }
        for i in items
    ]


@router.post("/roadmap/{item_id}/toggle")
def toggle_roadmap_item(item_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    item = db.query(LearningRoadmapItem).filter(LearningRoadmapItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Roadmap item not found.")
    item.completed = not item.completed
    item.completed_at = datetime.utcnow() if item.completed else None
    db.commit()
    return {"id": item.id, "completed": item.completed}


@router.get("/daily-plan")
def get_daily_plan(db: Session = Depends(get_db)) -> dict[str, Any]:
    act = _get_or_create_daily_activity(db)
    return {
        "date": act.activity_date.isoformat(),
        "speaking_minutes": round(act.speaking_seconds / 60, 1),
        "steps": get_daily_plan_schedule(act),
    }


@router.post("/daily-plan/{step_id}/toggle")
def toggle_daily_plan_step(step_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    act = _get_or_create_daily_activity(db)
    mapping = {
        "warmup": "warmup_done",
        "pronunciation": "pronunciation_done",
        "vocab_grammar": "vocab_grammar_done",
        "professional": "professional_done",
        "revision": "revision_done",
    }
    attr = mapping.get(step_id)
    if not attr:
        raise HTTPException(status_code=404, detail="Invalid daily plan step.")
    setattr(act, attr, not getattr(act, attr))
    db.commit()
    return {"steps": get_daily_plan_schedule(act)}


@router.get("/dashboard")
def dashboard_data(
    period: str = Query("weekly", pattern="^(daily|weekly|monthly)$"),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return get_dashboard_analytics(db, period)


@router.get("/reports/export")
def export_report(
    format: str = Query("csv", pattern="^(csv|pdf)$"),
    period: str = Query("monthly", pattern="^(daily|weekly|monthly)$"),
    db: Session = Depends(get_db),
) -> Response:
    if format == "pdf":
        pdf_bytes = export_report_pdf(db, period)
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="flexspeak-report-{period}.pdf"'},
        )
    csv_text = export_report_csv(db, period)
    return Response(
        content=csv_text,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="flexspeak-report-{period}.csv"'},
    )


@router.post("/interview/prepare")
async def prepare_interview(
    role_title: str = Form("Software Engineer"),
    resume_text: str = Form(""),
    job_description: str = Form(""),
    resume_file: UploadFile | None = File(None),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    extracted_resume = resume_text
    if resume_file is not None:
        raw_bytes = await resume_file.read()
        if resume_file.filename and resume_file.filename.lower().endswith(".pdf"):
            extracted_resume = extract_text_from_pdf_bytes(raw_bytes)
        else:
            extracted_resume = raw_bytes.decode("utf-8", errors="ignore")

    cfg = db.query(AppSettingsModel).first()
    res = await generate_interview_questions(
        role_title=role_title,
        resume_text=extracted_resume,
        job_description=job_description,
        model=cfg.llm_model if cfg else None,
    )

    ctx = InterviewContext(
        role_title=role_title,
        resume_text=extracted_resume[:10000],
        job_description=job_description[:10000],
        extracted_skills=res["skills"],
        generated_questions=res["questions"],
    )
    db.add(ctx)
    db.commit()
    db.refresh(ctx)

    return {"id": ctx.id, "role_title": role_title, **res}


@router.get("/interview/latest")
def get_latest_interview(db: Session = Depends(get_db)) -> dict[str, Any] | None:
    ctx = db.query(InterviewContext).order_by(desc(InterviewContext.id)).first()
    if not ctx:
        return None
    return {
        "id": ctx.id,
        "role_title": ctx.role_title,
        "skills": ctx.extracted_skills,
        "questions": ctx.generated_questions,
        "created_at": ctx.created_at.isoformat(),
    }


@router.get("/memory")
def list_memory(db: Session = Depends(get_db)) -> dict[str, Any]:
    return export_all_memory(db)


@router.post("/memory")
async def add_memory_fact(payload: MemoryFactCreateRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    cfg = db.query(AppSettingsModel).first()
    fact = await store_memory_fact(
        db,
        category=payload.category,
        fact_key=payload.fact_key,
        fact_value=payload.fact_value,
        model=cfg.llm_model if cfg else None,
    )
    return {"id": fact.id, "category": fact.category, "fact_key": fact.fact_key, "fact_value": fact.fact_value}


@router.delete("/memory/{fact_id}")
def delete_memory_fact(fact_id: int, db: Session = Depends(get_db)) -> dict[str, bool]:
    fact = db.query(MemoryFact).filter(MemoryFact.id == fact_id).first()
    if not fact:
        raise HTTPException(status_code=404, detail="Memory fact not found.")
    db.delete(fact)
    db.commit()
    return {"deleted": True}


@router.get("/memory/export")
def export_memory(db: Session = Depends(get_db)) -> dict[str, Any]:
    return export_all_memory(db)


@router.delete("/memory/clear-all")
def clear_all_user_data(db: Session = Depends(get_db)) -> dict[str, bool]:
    db.query(MemoryFact).delete()
    db.query(MistakeRecord).delete()
    db.query(ConversationMessage).delete()
    db.query(ConversationSession).delete()
    db.query(PronunciationAttempt).delete()
    db.commit()
    return {"cleared": True}


@router.post("/sessions/{session_id}/end-feedback")
async def end_session_feedback(session_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    """Generate end-of-session coaching summary (especially for Conversation Mode)."""
    session = db.query(ConversationSession).filter(ConversationSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found.")

    user_msgs = (
        db.query(ConversationMessage)
        .filter(ConversationMessage.session_id == session_id, ConversationMessage.role == "user")
        .all()
    )
    if not user_msgs:
        return {
            "session_id": session_id,
            "summary": "No spoken turns recorded in this session yet.",
            "corrections": [],
            "stats": {"words": 0, "fillers": 0, "avg_wpm": 0},
        }

    cfg = db.query(AppSettingsModel).first()
    model = cfg.llm_model if cfg else settings.default_llm_model
    show_hindi = cfg.show_hindi_explanations if cfg else True

    corrections: list[dict[str, Any]] = []
    for m in user_msgs[-5:]:
        g = await analyze_grammar(m.content, model=model, include_hindi=show_hindi)
        if g.get("has_errors"):
            corrections.append(g)

    session.ended_at = datetime.utcnow()
    summary = (
        f"Completed '{session.topic}' ({session.mode} mode): {session.user_words_count} words spoken, "
        f"{session.filler_words_count} filler words, avg pace {session.avg_wpm or 'N/A'} WPM. "
        f"Found {len(corrections)} sentences to refine."
    )
    session.summary = summary
    db.commit()

    return {
        "session_id": session_id,
        "summary": summary,
        "corrections": corrections,
        "stats": {
            "words": session.user_words_count,
            "fillers": session.filler_words_count,
            "avg_wpm": session.avg_wpm,
        },
    }


@router.post("/roadmap/adapt")
def adapt_roadmap(db: Session = Depends(get_db)) -> dict[str, Any]:
    """Adapt upcoming uncompleted roadmap items based on recurring mistakes."""
    top_mistake = (
        db.query(MistakeRecord)
        .filter(MistakeRecord.mastered.is_(False))
        .order_by(desc(MistakeRecord.occurrences))
        .first()
    )
    upcoming = (
        db.query(LearningRoadmapItem)
        .filter(LearningRoadmapItem.completed.is_(False))
        .order_by(LearningRoadmapItem.day_number)
        .limit(5)
        .all()
    )
    if top_mistake and upcoming:
        for item in upcoming:
            item.focus_area = top_mistake.category
            item.description = (
                f"Adaptive focus on '{top_mistake.category}': practice '{top_mistake.corrected_sentence}' "
                f"instead of '{top_mistake.original_sentence}'."
            )
        db.commit()
        return {"adapted_days": len(upcoming), "focus_category": top_mistake.category}
    return {"adapted_days": 0, "focus_category": None}
