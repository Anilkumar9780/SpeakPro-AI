"""SQLAlchemy ORM models for FlexSpeak AI."""

from __future__ import annotations

from datetime import datetime, date
from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.database.db import Base


class UserProfile(Base):
    __tablename__ = "user_profiles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    name: Mapped[str] = mapped_column(String(120), default="Developer")
    native_language: Mapped[str] = mapped_column(String(64), default="Hindi")
    profession: Mapped[str] = mapped_column(String(120), default="Software Developer")
    estimated_cefr: Mapped[str] = mapped_column(String(8), default="B1")
    cefr_note: Mapped[str] = mapped_column(
        String(255),
        default="Informal estimate based on local practice",
    )
    learning_goals: Mapped[list[str]] = mapped_column(
        JSON,
        default=lambda: [
            "International job interviews",
            "Professional meetings",
            "Client communication",
            "Everyday conversations",
        ],
    )
    daily_goal_minutes: Mapped[int] = mapped_column(Integer, default=30)
    self_reported_confidence: Mapped[int] = mapped_column(Integer, default=3)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=datetime.utcnow, onupdate=datetime.utcnow
    )


class AppSettingsModel(Base):
    __tablename__ = "app_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    llm_model: Mapped[str] = mapped_column(String(120), default="qwen2.5:3b")
    whisper_model: Mapped[str] = mapped_column(String(64), default="base.en")
    tts_engine: Mapped[str] = mapped_column(String(64), default="kokoro")
    tts_voice: Mapped[str] = mapped_column(String(64), default="af_heart")
    ai_speaking_speed: Mapped[float] = mapped_column(Float, default=1.0)
    correction_mode: Mapped[str] = mapped_column(String(32), default="instant")
    difficulty_level: Mapped[str] = mapped_column(String(32), default="adaptive")
    show_hindi_explanations: Mapped[bool] = mapped_column(Boolean, default=True)
    silence_detection_ms: Mapped[int] = mapped_column(Integer, default=900)
    save_audio_recordings: Mapped[bool] = mapped_column(Boolean, default=False)
    hardware_acceleration: Mapped[str] = mapped_column(String(32), default="auto")
    theme: Mapped[str] = mapped_column(String(16), default="dark")
    selected_mic_id: Mapped[str] = mapped_column(String(255), default="default")
    selected_speaker_id: Mapped[str] = mapped_column(String(255), default="default")
    lan_access_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    active_teacher_persona: Mapped[str] = mapped_column(String(64), default="friendly_coach")
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=datetime.utcnow, onupdate=datetime.utcnow
    )


class UserAccount(Base):
    __tablename__ = "user_accounts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    username: Mapped[str] = mapped_column(String(120), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    name: Mapped[str] = mapped_column(String(120), default="Developer")
    plan_tier: Mapped[str] = mapped_column(String(32), default="free")
    organization_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class PairedDevice(Base):
    __tablename__ = "paired_devices"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    device_name: Mapped[str] = mapped_column(String(120))
    platform: Mapped[str] = mapped_column(String(32), default="android")
    token_jti: Mapped[str] = mapped_column(String(64), index=True)
    trusted: Mapped[bool] = mapped_column(Boolean, default=True)
    last_seen_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class PairingCode(Base):
    __tablename__ = "pairing_codes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    code: Mapped[str] = mapped_column(String(16), unique=True, index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime)
    used: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class ConversationSession(Base):
    __tablename__ = "conversation_sessions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    mode: Mapped[str] = mapped_column(String(64), default="free")
    topic: Mapped[str] = mapped_column(String(255), default="Free Conversation")
    correction_mode: Mapped[str] = mapped_column(String(32), default="instant")
    started_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    duration_seconds: Mapped[int] = mapped_column(Integer, default=0)
    user_words_count: Mapped[int] = mapped_column(Integer, default=0)
    filler_words_count: Mapped[int] = mapped_column(Integer, default=0)
    avg_wpm: Mapped[float] = mapped_column(Float, default=0.0)
    summary: Mapped[str | None] = mapped_column(Text, nullable=True)

    messages: Mapped[list[ConversationMessage]] = relationship(
        back_populates="session", cascade="all, delete-orphan"
    )


class ConversationMessage(Base):
    __tablename__ = "conversation_messages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    session_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("conversation_sessions.id", ondelete="CASCADE")
    )
    role: Mapped[str] = mapped_column(String(16))  # user | assistant | system
    content: Mapped[str] = mapped_column(Text)
    corrected_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    professional_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    hindi_explanation: Mapped[str | None] = mapped_column(Text, nullable=True)
    wpm: Mapped[float | None] = mapped_column(Float, nullable=True)
    filler_count: Mapped[int] = mapped_column(Integer, default=0)
    stt_latency_ms: Mapped[float | None] = mapped_column(Float, nullable=True)
    llm_latency_ms: Mapped[float | None] = mapped_column(Float, nullable=True)
    tts_latency_ms: Mapped[float | None] = mapped_column(Float, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    session: Mapped[ConversationSession] = relationship(back_populates="messages")


class MistakeRecord(Base):
    __tablename__ = "mistake_records"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    session_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    category: Mapped[str] = mapped_column(String(64), default="grammar")
    original_sentence: Mapped[str] = mapped_column(Text)
    corrected_sentence: Mapped[str] = mapped_column(Text)
    professional_sentence: Mapped[str | None] = mapped_column(Text, nullable=True)
    explanation_en: Mapped[str] = mapped_column(Text)
    explanation_hi: Mapped[str | None] = mapped_column(Text, nullable=True)
    occurrences: Mapped[int] = mapped_column(Integer, default=1)
    mastered: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    last_seen_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class VocabularyItem(Base):
    __tablename__ = "vocabulary_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    word: Mapped[str] = mapped_column(String(120), unique=True, index=True)
    category: Mapped[str] = mapped_column(String(64), default="professional")
    hindi_meaning: Mapped[str] = mapped_column(String(255))
    english_definition: Mapped[str] = mapped_column(Text)
    example_sentence: Mapped[str] = mapped_column(Text)
    synonyms: Mapped[list[str]] = mapped_column(JSON, default=list)
    antonyms: Mapped[list[str]] = mapped_column(JSON, default=list)
    user_sentence: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(32), default="new")  # new | learning | learned
    saved: Mapped[bool] = mapped_column(Boolean, default=False)
    ease_factor: Mapped[float] = mapped_column(Float, default=2.5)
    interval_days: Mapped[int] = mapped_column(Integer, default=1)
    next_review_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    review_count: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class PronunciationAttempt(Base):
    __tablename__ = "pronunciation_attempts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    target_text: Mapped[str] = mapped_column(Text)
    focus_area: Mapped[str] = mapped_column(String(64), default="general")
    transcript: Mapped[str] = mapped_column(Text)
    avg_confidence: Mapped[float | None] = mapped_column(Float, nullable=True)
    speech_rate_wpm: Mapped[float | None] = mapped_column(Float, nullable=True)
    duration_sec: Mapped[float] = mapped_column(Float, default=0.0)
    uncertain_words: Mapped[list[str]] = mapped_column(JSON, default=list)
    feedback: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class DailyActivity(Base):
    __tablename__ = "daily_activities"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    activity_date: Mapped[date] = mapped_column(Date, unique=True, index=True, default=date.today)
    speaking_seconds: Mapped[int] = mapped_column(Integer, default=0)
    warmup_done: Mapped[bool] = mapped_column(Boolean, default=False)
    pronunciation_done: Mapped[bool] = mapped_column(Boolean, default=False)
    vocab_grammar_done: Mapped[bool] = mapped_column(Boolean, default=False)
    professional_done: Mapped[bool] = mapped_column(Boolean, default=False)
    revision_done: Mapped[bool] = mapped_column(Boolean, default=False)
    words_spoken: Mapped[int] = mapped_column(Integer, default=0)
    filler_words: Mapped[int] = mapped_column(Integer, default=0)
    grammar_checks: Mapped[int] = mapped_column(Integer, default=0)
    grammar_clean: Mapped[int] = mapped_column(Integer, default=0)


class LearningRoadmapItem(Base):
    __tablename__ = "learning_roadmap"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    day_number: Mapped[int] = mapped_column(Integer, index=True)
    phase: Mapped[str] = mapped_column(String(64))
    title: Mapped[str] = mapped_column(String(255))
    focus_area: Mapped[str] = mapped_column(String(64))
    description: Mapped[str] = mapped_column(Text)
    completed: Mapped[bool] = mapped_column(Boolean, default=False)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)


class MemoryFact(Base):
    __tablename__ = "memory_facts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    category: Mapped[str] = mapped_column(String(64), default="preference")
    fact_key: Mapped[str] = mapped_column(String(120), index=True)
    fact_value: Mapped[str] = mapped_column(Text)
    embedding: Mapped[list[float] | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=datetime.utcnow, onupdate=datetime.utcnow
    )


class InterviewContext(Base):
    __tablename__ = "interview_contexts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    role_title: Mapped[str] = mapped_column(String(200), default="Software Engineer")
    resume_text: Mapped[str] = mapped_column(Text, default="")
    job_description: Mapped[str] = mapped_column(Text, default="")
    extracted_skills: Mapped[list[str]] = mapped_column(JSON, default=list)
    generated_questions: Mapped[list[dict]] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class AIInterviewSession(Base):
    __tablename__ = "ai_interview_sessions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    candidate_name: Mapped[str] = mapped_column(String(120), default="Candidate")
    candidate_email: Mapped[str | None] = mapped_column(String(160), nullable=True)
    interview_type: Mapped[str] = mapped_column(String(64), default="Technical Interview")
    target_role: Mapped[str] = mapped_column(String(160), default="Full Stack Developer")
    years_experience: Mapped[float] = mapped_column(Float, default=2.0)
    current_designation: Mapped[str] = mapped_column(String(160), default="Software Developer")
    primary_skills: Mapped[list[str]] = mapped_column(JSON, default=list)
    secondary_skills: Mapped[list[str]] = mapped_column(JSON, default=list)
    preferred_language: Mapped[str] = mapped_column(String(48), default="English")
    difficulty: Mapped[str] = mapped_column(String(32), default="Intermediate")
    duration_minutes: Mapped[int] = mapped_column(Integer, default=30)
    focus_mode: Mapped[str] = mapped_column(String(24), default="practice")  # practice | strict
    status: Mapped[str] = mapped_column(String(24), default="setup")  # setup | ready | in_progress | paused | completed

    resume_filename: Mapped[str | None] = mapped_column(String(255), nullable=True)
    resume_text: Mapped[str] = mapped_column(Text, default="")
    job_description: Mapped[str] = mapped_column(Text, default="")
    extracted_resume: Mapped[dict] = mapped_column(JSON, default=dict)
    interview_plan: Mapped[dict] = mapped_column(JSON, default=dict)

    current_section_index: Mapped[int] = mapped_column(Integer, default=0)
    current_question_index: Mapped[int] = mapped_column(Integer, default=0)
    core_questions_asked: Mapped[int] = mapped_column(Integer, default=0)
    elapsed_seconds: Mapped[int] = mapped_column(Integer, default=0)

    focus_interruptions: Mapped[int] = mapped_column(Integer, default=0)
    focus_events: Mapped[list[dict]] = mapped_column(JSON, default=list)

    coding_challenge: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    coding_submission: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    report: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    overall_score: Mapped[float | None] = mapped_column(Float, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    started_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    turns: Mapped[list[AIInterviewTurn]] = relationship(
        back_populates="interview", cascade="all, delete-orphan"
    )


class AIInterviewTurn(Base):
    __tablename__ = "ai_interview_turns"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    interview_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("ai_interview_sessions.id", ondelete="CASCADE"), index=True
    )
    section_index: Mapped[int] = mapped_column(Integer, default=0)
    section_name: Mapped[str] = mapped_column(String(80), default="Introduction")
    question_index: Mapped[int] = mapped_column(Integer, default=0)
    is_follow_up: Mapped[bool] = mapped_column(Boolean, default=False)
    question_text: Mapped[str] = mapped_column(Text)
    answer_text: Mapped[str] = mapped_column(Text, default="")
    duration_sec: Mapped[float] = mapped_column(Float, default=0.0)
    ai_feedback: Mapped[str | None] = mapped_column(Text, nullable=True)
    missing_concepts: Mapped[list[str]] = mapped_column(JSON, default=list)
    suggested_answer: Mapped[str | None] = mapped_column(Text, nullable=True)
    technical_explanation: Mapped[str | None] = mapped_column(Text, nullable=True)
    score_estimate: Mapped[float | None] = mapped_column(Float, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    interview: Mapped[AIInterviewSession] = relationship(back_populates="turns")
