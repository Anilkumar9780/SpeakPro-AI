"""Specialized logical AI services sharing resident models via ModelRouting and ModelManager."""

from __future__ import annotations

import asyncio
from collections.abc import AsyncGenerator
from typing import Any

import numpy as np

from backend.ai.grammar_engine import analyze_grammar
from backend.ai.ollama_client import ollama_client
from backend.memory.memory_service import build_relevant_memory_context, store_memory_fact
from backend.orchestration.model_manager import model_manager
from backend.orchestration.model_routing import model_routing
from backend.services.ai_interview_service import (
    analyze_resume_and_jd,
    build_interviewer_prompt,
    compute_wav_duration_and_word_timings,
    extract_resume_text,
    generate_interview_plan,
    generate_interview_report,
)
from backend.speech.stt_service import stt_service
from backend.speech.tts_service import tts_service
from backend.speech.vad_service import AdaptiveSmartVAD


class NoiseSuppressionService:
    """Priority 1: Lightweight DSP DC-offset removal & soft spectral noise gate for 16kHz PCM16."""

    def process_pcm16(self, pcm16_bytes: bytes, noise_floor: float = 0.002) -> bytes:
        if not pcm16_bytes or len(pcm16_bytes) < 4:
            return pcm16_bytes
        samples = np.frombuffer(pcm16_bytes, dtype=np.int16).astype(np.float32) / 32768.0
        # Remove DC offset hum without altering speech formants
        samples = samples - float(np.mean(samples))
        rms = float(np.sqrt(np.mean(samples * samples)))
        # Soft attenuation only on ultra-quiet stationary noise below adaptive noise floor
        if rms < max(0.001, noise_floor * 0.8):
            samples = samples * 0.35
        return (np.clip(samples, -1.0, 1.0) * 32767).astype(np.int16).tobytes()


class SpeechDetectionService:
    """Priority 1: Silero VAD + adaptive noise-floor calibration."""

    def create_vad(self, **kwargs: Any) -> AdaptiveSmartVAD:
        return AdaptiveSmartVAD(**kwargs)


class SpeechRecognitionService:
    """Priority 2: Local Faster-Whisper INT8 CPU recognition."""

    def transcribe_pcm16(
        self, pcm_bytes: bytes, sample_rate: int = 16000, model_override: str | None = None
    ) -> dict[str, Any]:
        model_name = model_routing.get_model_name("transcription", override=model_override)
        key = f"whisper:{model_name}"
        model_manager.mark_inference_start(key)
        try:
            return stt_service.transcribe_pcm16(pcm_bytes, sample_rate, model_name)
        finally:
            model_manager.mark_inference_end(key)


class ConversationService:
    """Priority 3: Real-time conversational streaming using shared primary LLM."""

    async def stream_reply(
        self,
        messages: list[dict[str, str]],
        model_override: str | None = None,
        temperature: float = 0.7,
        max_tokens: int = 75,
    ) -> AsyncGenerator[str, None]:
        model_name = model_routing.get_model_name("conversation", override=model_override)
        model_manager.mark_inference_start(model_name)
        try:
            async for token in ollama_client.stream_chat(
                messages=messages,
                model=model_name,
                temperature=temperature,
                max_tokens=max_tokens,
            ):
                yield token
        finally:
            model_manager.mark_inference_end(model_name)


class InterviewIntelligenceService:
    """Priority 3: Role-specific interview prompt, CV personalization, and adaptive follow-up streaming."""

    def build_prompt(self, session: Any, previous_turns: list[Any], is_opening: bool = False) -> str:
        return build_interviewer_prompt(session, previous_turns, is_opening=is_opening)

    def deterministic_opening(self, session: Any) -> str:
        return (
            f"Hello {session.candidate_name}, welcome to your {session.interview_type} "
            f"for the {session.target_role} position. Let's begin with a brief introduction. "
            "Could you tell me about yourself and your recent experience?"
        )

    async def stream_question(
        self,
        messages: list[dict[str, str]],
        model_override: str | None = None,
        temperature: float = 0.55,
        max_tokens: int = 120,
    ) -> AsyncGenerator[str, None]:
        model_name = model_routing.get_model_name("interview", override=model_override)
        model_manager.mark_inference_start(model_name)
        try:
            async for token in ollama_client.stream_chat(
                messages=messages,
                model=model_name,
                temperature=temperature,
                max_tokens=max_tokens,
            ):
                yield token
        finally:
            model_manager.mark_inference_end(model_name)


class SpeechSynthesisService:
    """Priority 4: Local Kokoro neural TTS with incremental phrase synthesis and word timings."""

    def synthesize(self, text: str, speed: float = 1.0, voice: str | None = None) -> tuple[bytes, str, float]:
        model_manager.mark_inference_start("kokoro-v1.0")
        try:
            return tts_service.synthesize_wav(text, speed=speed, voice=voice)
        finally:
            model_manager.mark_inference_end("kokoro-v1.0")

    def synthesize_with_timings(
        self, text: str, speed: float = 1.0, voice: str | None = None
    ) -> tuple[bytes, str, float, float, list[dict[str, Any]]]:
        wav_bytes, engine, tts_ms = self.synthesize(text, speed=speed, voice=voice)
        dur, timings = compute_wav_duration_and_word_timings(wav_bytes, text)
        return wav_bytes, engine, tts_ms, dur, timings


class GrammarAnalysisService:
    """Priority 5: Background grammar correction reusing the loaded primary LLM."""

    async def analyze(self, sentence: str, model_override: str | None = None, include_hindi: bool = True) -> dict[str, Any]:
        model_name = model_routing.get_model_name("grammar", override=model_override)
        return await analyze_grammar(sentence, model=model_name, include_hindi=include_hindi)


class ResumeAnalysisService:
    """Setup-phase: Safe local PDF/DOCX extraction, skills extraction, and 6-section planning."""

    def extract_text(self, filename: str, raw_bytes: bytes) -> str:
        return extract_resume_text(filename, raw_bytes)

    async def analyze_and_plan(
        self,
        *,
        resume_text: str,
        job_description: str,
        target_role: str,
        interview_type: str,
        difficulty: str,
        duration_minutes: int,
        primary_skills: list[str],
    ) -> tuple[dict[str, Any], dict[str, Any]]:
        extracted = await analyze_resume_and_jd(resume_text, job_description)
        skills = primary_skills or extracted.get("technical_skills", [])
        plan = generate_interview_plan(
            target_role=target_role,
            interview_type=interview_type,
            difficulty=difficulty,
            duration_minutes=duration_minutes,
            primary_skills=skills,
            extracted_resume=extracted,
        )
        return extracted, plan


class MemoryService:
    """Priority 6: Conversation context retrieval and deferred/CPU-safe memory indexing."""

    async def get_context(self, db: Any, query_text: str, use_embeddings: bool = False) -> str:
        # During live voice calls, never call embedding model on GPU to avoid evicting primary LLM
        allow_emb = use_embeddings and not model_manager.has_active_call()
        model_name = model_routing.get_model_name("embeddings")
        return await build_relevant_memory_context(
            db, query_text, model=model_name, use_embeddings=allow_emb
        )

    async def index_fact(self, db: Any, category: str, fact_key: str, fact_value: str) -> Any:
        if model_manager.has_active_call():
            return None
        model_name = model_routing.get_model_name("embeddings")
        return await store_memory_fact(db, category, fact_key, fact_value, model=model_name)


class EvaluationService:
    """Priority 6: Post-interview or background answer evaluation and transparent report generation."""

    async def generate_report(self, session: Any, turns: list[Any]) -> dict[str, Any]:
        return await generate_interview_report(session, turns)


noise_suppression_service = NoiseSuppressionService()
speech_detection_service = SpeechDetectionService()
speech_recognition_service = SpeechRecognitionService()
conversation_service = ConversationService()
interview_intelligence_service = InterviewIntelligenceService()
speech_synthesis_service = SpeechSynthesisService()
grammar_analysis_service = GrammarAnalysisService()
resume_analysis_service = ResumeAnalysisService()
memory_service = MemoryService()
evaluation_service = EvaluationService()
