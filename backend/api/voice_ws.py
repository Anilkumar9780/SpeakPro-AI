"""Real-time full-duplex WebSocket handler for AI Voice Calls.

Pipeline:
  PCM16 audio frames -> AdaptiveSmartVAD -> Faster-Whisper STT
  -> Conversation Manager (rolling history) -> Ollama token stream
  -> Sentence/Phrase segmenter -> Streaming Kokoro TTS queue -> Client audio queue
  with turn_id cancellation tokens for <200ms barge-in interruption.
"""

from __future__ import annotations

import asyncio
import base64
import json
import re
import time
import uuid
import wave
from datetime import date, datetime
from typing import Any

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from backend.ai.conversation_engine import (
    ConversationState,
    update_state_after_ai_turn,
    update_state_after_user_turn,
)
from backend.ai.grammar_engine import analyze_grammar
from backend.ai.ollama_client import ollama_client
from backend.analytics.fluency import analyze_fluency
from backend.core.config import settings
from backend.database.db import SessionLocal
from backend.database.account_data import account_id
from backend.database.models import (
    AppSettingsModel,
    ConversationMessage,
    ConversationSession,
    DailyActivity,
    MistakeRecord,
    UserProfile,
)
from backend.memory.memory_service import build_relevant_memory_context
from backend.orchestration.model_manager import model_manager
from backend.orchestration.orchestrator import TaskPriority, ai_orchestrator
from backend.prompts.coach_prompts import build_coach_system_prompt
from backend.speech.speaker_verifier import speaker_verifier
from backend.speech.stt_service import stt_service
from backend.speech.tts_service import tts_service
from backend.speech.turn_detector import is_thought_incomplete
from backend.speech.vad_service import AdaptiveSmartVAD

ws_router = APIRouter()

GREETINGS_BY_MODE: dict[str, str] = {
    "friendly": "Hey! How was your day?",
    "free": "Hey! How was your day?",
    "professional": "Hey! How's work going today?",
    "interview": "Hi! Thanks for joining. Tell me a bit about yourself and what you've been building lately.",
    "teacher": "Hey! Ready for some English practice? What would you like to talk about today?",
    "random": "Hey! Random question for you: if you could build any app in a weekend, what would it be?",
}

_SENTENCE_SPLIT_RE = re.compile(r"(.+?(?:[.!?](?:\s|$)|[,;:](?=\s)|\n))", re.DOTALL)


def _pop_speakable_phrase(buffer: str, is_first: bool = False) -> tuple[str | None, str]:
    """Extract a natural speakable phrase from the streaming token buffer without stalling on short prefixes."""
    min_sentence_chars = 10 if is_first else 14
    min_clause_chars = 24 if is_first else 32
    accumulated_end = 0

    for match in _SENTENCE_SPLIT_RE.finditer(buffer):
        accumulated_end = match.end()
        candidate = buffer[:accumulated_end].strip()
        last_char = candidate[-1:] if candidate else ""
        if last_char in (".", "!", "?", "\n") or candidate.endswith(("\n",)):
            if len(candidate) >= min_sentence_chars:
                return candidate, buffer[accumulated_end:]
        elif last_char in (",", ";", ":"):
            if len(candidate) >= min_clause_chars:
                return candidate, buffer[accumulated_end:]

    # Fallback for long unpunctuated run-on clauses so first audio never stalls
    if is_first and len(buffer) >= 65:
        split_at = buffer.rfind(" ", 30, 65)
        if split_at > 20:
            return buffer[:split_at].strip(), buffer[split_at + 1 :]

    return None, buffer


def _quick_suggestions(mode: str, ai_reply: str) -> list[str]:
    if mode == "interview":
        return [
            "In my recent project, I handled the frontend and API integration.",
            "Let me walk you through that using the STAR method.",
        ]
    if mode == "developer":
        return [
            "We chose that approach to reduce latency and keep the code clean.",
            "I'm currently debugging an API integration issue.",
        ]
    if "?" in ai_reply:
        return [
            "Actually, it's been pretty busy today.",
            "Let me give you a quick example.",
        ]
    return ["That makes sense, let me add one more thing."]


@ws_router.websocket("/ws/voice")
async def voice_call_ws(websocket: WebSocket) -> None:
    await websocket.accept()
    db = SessionLocal()
    cfg = db.query(AppSettingsModel).first()
    profile = db.query(UserProfile).first()

    state: dict[str, Any] = {
        "mode": "friendly",
        "topic": "Daily Life",
        "correction_mode": "conversation",  # Natural Conversation Mode is default
        "muted": False,
        "paused": False,
        "ai_speaking": False,
        "session_id": None,
        "speaking_speed": cfg.ai_speaking_speed if cfg else 1.0,
        "ai_voice": cfg.tts_voice if cfg else settings.tts_voice,
        "llm_model": cfg.llm_model if cfg else settings.default_llm_model,
        "whisper_model": cfg.whisper_model if cfg else settings.whisper_model,
        "show_hindi": cfg.show_hindi_explanations if cfg else True,
        "save_audio": cfg.save_audio_recordings if cfg else False,
        "active_turn_id": 0,
        "active_generation_id": "",
        "active_tts_generations": 0,
        "cancelled_generations": 0,
        "greeted": False,
        "greeting_in_progress": False,
        "call_summary": "",
        "rolling_turns": [],  # list of {"role": ..., "content": ...}
        "backend_frames": 0,
        "stt_requests": 0,
        "last_transcript": "",
        "conv_state": ConversationState(
            english_level=profile.estimated_cefr if profile else "B1",
            user_profession=profile.profession if profile else "Software Developer",
        ),
    }

    vad = AdaptiveSmartVAD(
        base_threshold=0.005,
        normal_silence_ms=cfg.silence_detection_ms if cfg else settings.vad_silence_ms,
        thinking_silence_ms=2000,
        max_hesitation_ms=4000,
        enable_inactivity_prompt=False,
        use_silero=True,
    )
    active_task: asyncio.Task | None = None

    def _ensure_session() -> ConversationSession:
        if state["session_id"]:
            s = db.query(ConversationSession).filter(ConversationSession.id == state["session_id"]).first()
            if s:
                return s
        s = ConversationSession(
            mode=state["mode"],
            topic=state["topic"],
            correction_mode=state["correction_mode"],
        )
        db.add(s)
        db.commit()
        db.refresh(s)
        state["session_id"] = s.id
        return s

    async def _send_json(payload: dict[str, Any]) -> None:
        try:
            await websocket.send_text(json.dumps(payload))
        except Exception:
            pass

    def _cancel_active_turn() -> int:
        if state["active_generation_id"] and active_task and not active_task.done():
            state["cancelled_generations"] += 1
        state["active_turn_id"] += 1
        state["active_generation_id"] = uuid.uuid4().hex[:12]
        state["ai_speaking"] = False
        if active_task and not active_task.done():
            active_task.cancel()
        return state["active_turn_id"]

    async def _send_greeting(turn_id: int) -> None:
        greeting = GREETINGS_BY_MODE.get(state["mode"], GREETINGS_BY_MODE["free"])
        gen_id = state["active_generation_id"]
        if turn_id != state["active_turn_id"] or gen_id != state["active_generation_id"]:
            return
        state["greeting_in_progress"] = True
        await _send_json({"type": "status", "status": "speaking", "turn_id": turn_id, "generation_id": gen_id})
        state["ai_speaking"] = True
        state["active_tts_generations"] += 1
        try:
            wav_bytes, tts_engine, tts_ms = await asyncio.to_thread(
                tts_service.synthesize_wav, greeting, state["speaking_speed"], state["ai_voice"]
            )
        finally:
            state["active_tts_generations"] = max(0, state["active_tts_generations"] - 1)
            state["greeting_in_progress"] = False
        if turn_id != state["active_turn_id"] or gen_id != state["active_generation_id"]:
            return
        audio_b64 = base64.b64encode(wav_bytes).decode("ascii") if wav_bytes else ""
        sess_id = _ensure_session().id
        await _send_json(
            {
                "type": "ai_audio_chunk",
                "session_id": sess_id,
                "turn_id": turn_id,
                "generation_id": gen_id,
                "audio_chunk_id": f"{gen_id}:0",
                "seq": 0,
                "text": greeting,
                "audio_base64": audio_b64,
                "tts_engine": tts_engine,
                "tts_ms": tts_ms,
            }
        )
        await _send_json(
            {
                "type": "ai_complete",
                "turn_id": turn_id,
                "generation_id": gen_id,
                "session_id": sess_id,
                "text": greeting,
                "suggested_responses": _quick_suggestions(state["mode"], greeting),
                "latency": {"stt_ms": 0.0, "llm_ms": 0.0, "ttfa_ms": tts_ms, "tts_ms": tts_ms},
            }
        )
        state["rolling_turns"].append({"role": "assistant", "content": greeting})

    async def _handle_user_utterance(
        turn_id: int,
        transcript: str,
        duration_sec: float,
        stt_latency_ms: float,
        word_timestamps: list[dict[str, Any]] | None = None,
        eot_ms: float = 0.0,
        t0_speech_end: float = 0.0,
    ) -> None:
        session = _ensure_session()
        gen_id = state["active_generation_id"]
        if turn_id != state["active_turn_id"] or gen_id != state["active_generation_id"]:
            return
        rt_key = f"voice:{id(websocket)}:{turn_id}"
        ai_orchestrator.start_realtime_turn(rt_key)

        await _send_json({"type": "status", "status": "thinking", "turn_id": turn_id})
        turn_start = time.perf_counter()

        fluency = analyze_fluency(transcript, duration_sec, word_timestamps)
        cefr = profile.estimated_cefr if profile else "B1"
        memory_ctx = await build_relevant_memory_context(
            db, transcript, model=state["llm_model"], use_embeddings=False
        )

        # Maintain rolling summary for long 30+ min calls
        if len(state["rolling_turns"]) > 14:
            older = state["rolling_turns"][:-10]
            state["rolling_turns"] = state["rolling_turns"][-10:]
            topics = [t["content"][:80] for t in older if t["role"] == "user"][-3:]
            state["call_summary"] = "User previously mentioned: " + " | ".join(topics)

        conv_state: ConversationState = state["conv_state"]
        conv_state.conversation_mode = state["mode"]
        conv_state.correction_mode = state["correction_mode"]
        next_action = update_state_after_user_turn(conv_state, transcript)
        await _send_json(
            {
                "type": "topic_update",
                "topic": conv_state.current_topic,
                "subtopic": conv_state.subtopic,
            }
        )

        sys_prompt = build_coach_system_prompt(
            mode=state["mode"],
            topic=conv_state.current_topic,
            correction_mode=state["correction_mode"],
            cefr_level=cefr,
            show_hindi=state["show_hindi"],
            memory_context=memory_ctx,
            call_summary=state["call_summary"],
            structured_state=conv_state.to_prompt_context(),
            next_action=next_action,
        )

        messages = [{"role": "system", "content": sys_prompt}]
        messages.extend(state["rolling_turns"][-12:])
        messages.append({"role": "user", "content": transcript})

        phrase_queue: asyncio.Queue[str | None] = asyncio.Queue(maxsize=16)
        ttfa_ms: float | None = None
        ttfa_from_speech_end_ms: float | None = None
        first_phrase_ms: float | None = None
        tts_first_chunk_ms: float | None = None
        tts_transmit_ms: float | None = None
        total_tts_ms = 0.0
        delivered_phrases: list[str] = []

        async def _tts_worker() -> None:
            nonlocal ttfa_ms, ttfa_from_speech_end_ms, tts_first_chunk_ms, tts_transmit_ms, total_tts_ms
            seq = 0
            state["active_tts_generations"] += 1
            try:
                while True:
                    phrase = await phrase_queue.get()
                    if phrase is None:
                        break
                    if turn_id != state["active_turn_id"] or gen_id != state["active_generation_id"]:
                        break
                    t6 = time.perf_counter()
                    wav_bytes, tts_engine, tts_ms = await asyncio.to_thread(
                        tts_service.synthesize_wav, phrase, state["speaking_speed"], state["ai_voice"]
                    )
                    if turn_id != state["active_turn_id"] or gen_id != state["active_generation_id"]:
                        break
                    t7 = time.perf_counter()
                    total_tts_ms += tts_ms
                    if tts_first_chunk_ms is None:
                        tts_first_chunk_ms = round((t7 - t6) * 1000, 1)
                    audio_b64 = base64.b64encode(wav_bytes).decode("ascii") if wav_bytes else ""
                    delivered_phrases.append(phrase)
                    await _send_json(
                        {
                            "type": "ai_audio_chunk",
                            "session_id": session.id,
                            "turn_id": turn_id,
                            "generation_id": gen_id,
                            "audio_chunk_id": f"{gen_id}:{seq}",
                            "seq": seq,
                            "text": phrase,
                            "audio_base64": audio_b64,
                            "tts_engine": tts_engine,
                            "tts_ms": tts_ms,
                        }
                    )
                    t8 = time.perf_counter()
                    if ttfa_ms is None:
                        ttfa_ms = round((t8 - turn_start) * 1000, 1)
                        tts_transmit_ms = round((t8 - llm_start) * 1000, 1)
                        if t0_speech_end > 0:
                            ttfa_from_speech_end_ms = round((t8 - t0_speech_end) * 1000, 1)
                        state["ai_speaking"] = True
                        await _send_json({"type": "status", "status": "speaking", "turn_id": turn_id, "generation_id": gen_id})
                    seq += 1
            finally:
                state["active_tts_generations"] = max(0, state["active_tts_generations"] - 1)

        tts_task = asyncio.create_task(_tts_worker())
        full_reply = ""
        phrase_buf = ""
        llm_ttft_ms: float | None = None
        token_count = 0
        llm_latency_ms = 0.0
        llm_start = time.perf_counter()

        try:
            wants_detail = any(k in transcript.lower() for k in ("explain", "detail", "example", "hindi"))
            async for token in ollama_client.stream_chat(
                messages=messages,
                model=state["llm_model"],
                temperature=0.7,
                max_tokens=200 if wants_detail else 75,
            ):
                if turn_id != state["active_turn_id"]:
                    raise asyncio.CancelledError()
                if llm_ttft_ms is None:
                    llm_ttft_ms = round((time.perf_counter() - llm_start) * 1000, 1)
                token_count += 1
                full_reply += token
                phrase_buf += token
                await _send_json({"type": "ai_token", "turn_id": turn_id, "generation_id": gen_id, "token": token})

                speakable, phrase_buf = _pop_speakable_phrase(phrase_buf, is_first=(first_phrase_ms is None))
                if speakable:
                    if first_phrase_ms is None:
                        first_phrase_ms = round((time.perf_counter() - llm_start) * 1000, 1)
                    await phrase_queue.put(speakable)

            llm_latency_ms = round((time.perf_counter() - llm_start) * 1000, 1)
            if phrase_buf.strip() and turn_id == state["active_turn_id"]:
                if first_phrase_ms is None:
                    first_phrase_ms = llm_latency_ms
                await phrase_queue.put(phrase_buf.strip())
            await phrase_queue.put(None)
            await tts_task

        except asyncio.CancelledError:
            tts_task.cancel()
            state["ai_speaking"] = False
            ai_orchestrator.end_realtime_turn(rt_key)
            # Record user's turn, but do NOT record unheard/interrupted AI text as delivered history
            state["rolling_turns"].append({"role": "user", "content": transcript})
            return
        except Exception as exc:
            tts_task.cancel()
            state["ai_speaking"] = False
            ai_orchestrator.end_realtime_turn(rt_key)
            await _send_json({"type": "error", "message": f"Ollama error: {exc}"})
            await _send_json({"type": "status", "status": "listening"})
            return

        ai_orchestrator.end_realtime_turn(rt_key)
        full_reply = full_reply.strip()

        if turn_id != state["active_turn_id"]:
            return

        resolved_llm = await ollama_client.resolve_chat_model(state["llm_model"])
        tok_s = round(token_count / max(0.05, llm_latency_ms / 1000.0), 1)
        await _send_json(
            {
                "type": "ai_complete",
                "turn_id": turn_id,
                "generation_id": gen_id,
                "session_id": session.id,
                "text": full_reply,
                "fluency": fluency,
                "suggested_responses": _quick_suggestions(state["mode"], full_reply),
                "latency": {
                    "stt_ms": stt_latency_ms,
                    "eot_ms": eot_ms,
                    "llm_ttft_ms": llm_ttft_ms,
                    "first_phrase_ms": first_phrase_ms,
                    "tts_first_chunk_ms": tts_first_chunk_ms,
                    "tts_transmit_ms": tts_transmit_ms,
                    "llm_ms": llm_latency_ms,
                    "ttfa_ms": ttfa_ms,
                    "ttfa_from_speech_end_ms": ttfa_from_speech_end_ms,
                    "tts_ms": round(total_tts_ms, 1),
                    "tok_s": tok_s,
                },
                "diagnostics": {
                    "active_llm": resolved_llm,
                    "active_stt": state["whisper_model"],
                    "active_tts": tts_service.status["active_engine"],
                    "inference_device": "cuda (Ollama) / cpu (Whisper+Kokoro)",
                    "conv_state": {
                        "topic": conv_state.current_topic,
                        "subtopic": conv_state.subtopic,
                        "turn_count": conv_state.turn_count,
                        "last_action": conv_state.last_action,
                    },
                },
            }
        )

        # Save to rolling memory & structured state only after full delivery
        update_state_after_ai_turn(state["conv_state"], full_reply)
        state["rolling_turns"].append({"role": "user", "content": transcript})
        state["rolling_turns"].append({"role": "assistant", "content": full_reply})

        # Schedule Priority 5 grammar check via AIOrchestrator so it yields to live speech
        if state["correction_mode"] in ("instant", "strict"):
            async def _bg_grammar() -> None:
                g_res = await analyze_grammar(
                    transcript, model=state["llm_model"], include_hindi=state["show_hindi"]
                )
                if turn_id == state["active_turn_id"]:
                    if g_res.get("has_errors"):
                        b_db = SessionLocal()
                        try:
                            b_db.add(
                                MistakeRecord(
                                    session_id=session.id,
                                    category=g_res.get("category", "grammar"),
                                    original_sentence=transcript,
                                    corrected_sentence=g_res["corrected"],
                                    professional_sentence=g_res.get("professional"),
                                    explanation_en=g_res.get("explanation_en", ""),
                                    explanation_hi=g_res.get("explanation_hi", ""),
                                )
                            )
                            b_db.commit()
                        finally:
                            b_db.close()
                    await _send_json({"type": "grammar_feedback", "turn_id": turn_id, "grammar": g_res})

            ai_orchestrator.submit_background(
                TaskPriority.P5_BACKGROUND_GRAMMAR,
                f"grammar:{session.id}:{turn_id}",
                _bg_grammar,
            )
        grammar_res = None

        db.add(
            ConversationMessage(
                session_id=session.id,
                role="user",
                content=transcript,
                corrected_text=grammar_res["corrected"] if grammar_res else None,
                wpm=fluency["wpm"] or None,
                filler_count=fluency["filler_count"],
                stt_latency_ms=stt_latency_ms,
            )
        )
        db.add(
            ConversationMessage(
                session_id=session.id,
                role="assistant",
                content=full_reply,
                llm_latency_ms=llm_latency_ms,
                tts_latency_ms=round(total_tts_ms, 1),
            )
        )
        session.user_words_count += fluency["word_count"]
        session.filler_words_count += fluency["filler_count"]
        session.duration_seconds += int(round(duration_sec))
        if fluency["wpm"] > 0:
            session.avg_wpm = fluency["wpm"]

        today_act = db.query(DailyActivity).filter(DailyActivity.activity_date == date.today()).first()
        if not today_act:
            today_act = DailyActivity(activity_date=date.today())
            db.add(today_act)
        today_act.speaking_seconds += int(round(duration_sec))
        today_act.words_spoken += fluency["word_count"]
        today_act.filler_words += fluency["filler_count"]
        if grammar_res and grammar_res.get("llm_available", True):
            today_act.grammar_checks += 1
            if not grammar_res.get("has_errors"):
                today_act.grammar_clean += 1
        db.commit()

    try:
        call_key = f"voice:{id(websocket)}"
        model_manager.register_call_session(call_key)
        await _send_json({"type": "ready", "status": "initializing"})
        asyncio.create_task(model_manager.warmup_call_models(state["llm_model"], state["whisper_model"]))

        while True:
            msg = await websocket.receive()
            if msg.get("type") == "websocket.disconnect":
                break

            if "text" in msg and msg["text"]:
                data = json.loads(msg["text"])
                mtype = data.get("type")

                if mtype == "config":
                    state["mode"] = data.get("mode", state["mode"])
                    state["topic"] = data.get("topic", state["topic"])
                    state["correction_mode"] = data.get("correction_mode", state["correction_mode"])
                    state["speaking_speed"] = float(data.get("speaking_speed", state["speaking_speed"]))
                    state["ai_voice"] = str(data.get("ai_voice", state["ai_voice"]))
                    state["show_hindi"] = bool(data.get("show_hindi", state["show_hindi"]))
                    if "silence_ms" in data:
                        vad.normal_silence_ms = int(data["silence_ms"])
                    _ensure_session()
                    await _send_json({"type": "config_ack", "session_id": state["session_id"]})

                    if not state["greeted"] and data.get("auto_greet", True):
                        state["greeted"] = True
                        tid = _cancel_active_turn()
                        active_task = asyncio.create_task(_send_greeting(tid))

                elif mtype == "mute":
                    state["muted"] = True
                    vad.reset_all()
                elif mtype == "unmute":
                    state["muted"] = False
                elif mtype == "pause":
                    state["paused"] = True
                    vad.reset_all()
                elif mtype == "resume":
                    state["paused"] = False
                elif mtype == "barge_in":
                    tid = _cancel_active_turn()
                    await _send_json({"type": "barge_in_ack", "turn_id": tid})
                    await _send_json({"type": "status", "status": "listening"})
                elif mtype == "ai_playback_ended":
                    if data.get("turn_id") in (None, state["active_turn_id"]):
                        state["ai_speaking"] = False
                        await _send_json({"type": "status", "status": "listening"})

                elif mtype == "ptt_utterance":
                    b64_pcm = str(data.get("pcm16_base64", ""))
                    if b64_pcm:
                        pcm_bytes = base64.b64decode(b64_pcm)
                        state["stt_requests"] += 1
                        stt_res = await asyncio.to_thread(
                            stt_service.transcribe_pcm16, pcm_bytes, 16000, state["whisper_model"]
                        )
                        transcript = stt_res.get("text", "").strip()
                        state["last_transcript"] = transcript
                        await _send_json(
                            {
                                "type": "user_transcript",
                                "text": transcript or "(no speech recognized)",
                                "stt_ms": stt_res["latency_ms"],
                            }
                        )
                        if transcript:
                            tid = _cancel_active_turn()
                            active_task = asyncio.create_task(
                                _handle_user_utterance(
                                    tid,
                                    transcript,
                                    stt_res["duration_sec"],
                                    stt_res["latency_ms"],
                                    stt_res.get("words"),
                                    eot_ms=0.0,
                                )
                            )

                elif mtype == "text_turn":
                    text = str(data.get("text", "")).strip()
                    if text:
                        tid = _cancel_active_turn()
                        active_task = asyncio.create_task(
                            _handle_user_utterance(
                                tid,
                                text,
                                duration_sec=max(2.0, len(text.split()) / 2.2),
                                stt_latency_ms=0.0,
                            )
                        )

            elif "bytes" in msg and msg["bytes"]:
                state["backend_frames"] += 1
                if state["muted"] or state["paused"]:
                    continue

                vad_res = vad.process_chunk(msg["bytes"], ai_speaking=state["ai_speaking"])

                if state["backend_frames"] % 10 == 0 or vad_res["speech_started"]:
                    await _send_json(
                        {
                            "type": "vad_telemetry",
                            "backend_frames": state["backend_frames"],
                            "backend_rms": vad_res["rms"],
                            "noise_floor": vad_res.get("noise_floor", 0.002),
                            "vad_prob": vad_res.get("vad_prob", 0.0),
                            "vad_threshold": vad_res.get("vad_threshold", 0.005),
                            "speech_detected": vad_res["is_speech"],
                            "speech_duration_ms": vad_res.get("speech_duration_ms", 0.0),
                            "rejected_noise_frames": vad_res.get("rejected_noise_frames", 0),
                            "rejected_echo_frames": vad_res.get("rejected_echo_frames", 0),
                            "echo_protected": bool(vad_res.get("echo_protected", False)),
                            "active_tts_generations": state["active_tts_generations"],
                            "cancelled_generations": state["cancelled_generations"],
                            "speaker_verification": "active" if speaker_verifier.is_active() else "off",
                            "stt_requests": state["stt_requests"],
                            "last_transcript": state["last_transcript"],
                        }
                    )

                if vad_res["speech_started"]:
                    if state["ai_speaking"] and not state["greeting_in_progress"]:
                        tid = _cancel_active_turn()
                        await _send_json({"type": "barge_in_ack", "turn_id": tid})
                    if not state["greeting_in_progress"]:
                        await _send_json({"type": "status", "status": "user_speaking"})

                if vad_res.get("needs_semantic_check") and not state["ai_speaking"]:
                    partial_pcm = vad.peek_buffer_bytes()
                    if partial_pcm:
                        partial_stt = await asyncio.to_thread(
                            stt_service.transcribe_pcm16, partial_pcm, 16000, state["whisper_model"]
                        )
                        incomplete, _reason = is_thought_incomplete(partial_stt.get("text", ""))
                        if incomplete:
                            vad.extend_silence_for_incomplete_thought()

                if vad_res["utterance"]:
                    t1_eot = time.perf_counter()
                    t0_speech = float(vad_res.get("t0_speech_end") or 0.0)
                    measured_eot_ms = round((t1_eot - t0_speech) * 1000, 1) if t0_speech > 0 else float(vad_res.get("silence_acc_ms", 0.0))
                    pcm_bytes = vad_res["utterance"]
                    state["stt_requests"] += 1
                    if state["save_audio"]:
                        rec_dir = settings.data_dir / "recordings" / str(account_id.get())
                        rec_dir.mkdir(parents=True, exist_ok=True)
                        rec_path = rec_dir / f"turn_{int(time.time() * 1000)}.wav"
                        with wave.open(str(rec_path), "wb") as wf:
                            wf.setnchannels(1)
                            wf.setsampwidth(2)
                            wf.setframerate(16000)
                            wf.writeframes(pcm_bytes)

                    if speaker_verifier.is_active():
                        is_owner, sim = speaker_verifier.verify(pcm_bytes, sample_rate=16000)
                        if not is_owner:
                            await _send_json(
                                {"type": "speaker_rejected", "similarity": sim}
                            )
                            await _send_json({"type": "status", "status": "listening"})
                            continue

                    stt_res = await asyncio.to_thread(
                        stt_service.transcribe_pcm16, pcm_bytes, 16000, state["whisper_model"]
                    )
                    transcript = stt_res.get("text", "").strip()
                    no_speech_p = float(stt_res.get("no_speech_prob") or 0.0)
                    avg_conf = stt_res.get("avg_confidence")
                    clean_lower = transcript.lower().strip(".,!? ")
                    is_noise_hallucination = (
                        (no_speech_p >= 0.78 and (avg_conf is None or avg_conf < 0.45))
                        or (
                            clean_lower in {"thank you", "thanks for watching", "you", "bye", "subtitles by"}
                            and (stt_res.get("duration_sec", 0.0) < 0.8 or no_speech_p >= 0.6 or (avg_conf is not None and avg_conf < 0.55))
                        )
                    )
                    if is_noise_hallucination:
                        transcript = ""
                    state["last_transcript"] = transcript
                    if transcript:
                        await _send_json(
                            {
                                "type": "user_transcript",
                                "text": transcript,
                                "stt_ms": stt_res["latency_ms"],
                            }
                        )
                        tid = _cancel_active_turn()
                        active_task = asyncio.create_task(
                            _handle_user_utterance(
                                tid,
                                transcript,
                                stt_res["duration_sec"],
                                stt_res["latency_ms"],
                                stt_res.get("words"),
                                eot_ms=measured_eot_ms,
                                t0_speech_end=t0_speech,
                            )
                        )
                    else:
                        await _send_json({"type": "status", "status": "listening"})

    except WebSocketDisconnect:
        pass
    finally:
        model_manager.unregister_call_session(f"voice:{id(websocket)}")
        _cancel_active_turn()
        if state["session_id"]:
            s = db.query(ConversationSession).filter(ConversationSession.id == state["session_id"]).first()
            if s:
                s.ended_at = datetime.utcnow()
                db.commit()
        db.close()
