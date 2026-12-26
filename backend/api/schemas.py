"""Pydantic schemas for FlexSpeak AI REST API."""

from __future__ import annotations

from pydantic import BaseModel, Field


class ChatTurnRequest(BaseModel):
    session_id: int | None = None
    message: str = Field(..., min_length=1)
    mode: str = "free"
    topic: str = "Free Conversation"
    correction_mode: str = "instant"
    duration_seconds: float = 0.0
    include_audio: bool = False


class GrammarAnalyzeRequest(BaseModel):
    sentence: str = Field(..., min_length=1)
    include_hindi: bool = True


class SettingsUpdateRequest(BaseModel):
    llm_model: str | None = None
    whisper_model: str | None = None
    tts_engine: str | None = None
    tts_voice: str | None = None
    ai_speaking_speed: float | None = None
    correction_mode: str | None = None
    difficulty_level: str | None = None
    show_hindi_explanations: bool | None = None
    silence_detection_ms: int | None = None
    save_audio_recordings: bool | None = None
    hardware_acceleration: str | None = None
    theme: str | None = None
    selected_mic_id: str | None = None
    selected_speaker_id: str | None = None


class ProfileUpdateRequest(BaseModel):
    name: str | None = None
    profession: str | None = None
    estimated_cefr: str | None = None
    learning_goals: list[str] | None = None
    daily_goal_minutes: int | None = None
    self_reported_confidence: int | None = None


class AssessmentRequest(BaseModel):
    intro_sample: str = Field(..., min_length=5)
    grammar_sample: str = ""
    self_reported_confidence: int = 3


class VocabCreateRequest(BaseModel):
    word: str = Field(..., min_length=1)
    category: str = "professional"
    hindi_meaning: str = ""
    english_definition: str = ""
    example_sentence: str = ""


class VocabReviewRequest(BaseModel):
    quality: int = Field(..., ge=0, le=5)


class VocabSentenceRequest(BaseModel):
    sentence: str = Field(..., min_length=2)


class MemoryFactCreateRequest(BaseModel):
    category: str = "preference"
    fact_key: str = Field(..., min_length=1)
    fact_value: str = Field(..., min_length=1)


class TTSSpeakRequest(BaseModel):
    text: str = Field(..., min_length=1)
    speed: float = 1.0
    voice: str | None = None
