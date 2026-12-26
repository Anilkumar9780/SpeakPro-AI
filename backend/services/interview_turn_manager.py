"""Dedicated AI Interview State Machine and Continuous Answer Buffer."""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
import time
import uuid
from typing import Any

from backend.speech.turn_detector import is_explicit_completion, is_thought_incomplete


class InterviewState(str, Enum):
    INITIALIZING = "INITIALIZING"
    CONNECTING = "CONNECTING"
    SESSION_READY = "SESSION_READY"
    GENERATING_FIRST_QUESTION = "GENERATING_FIRST_QUESTION"
    AI_SPEAKING = "AI_SPEAKING"
    WAITING_FOR_CANDIDATE = "WAITING_FOR_CANDIDATE"
    CANDIDATE_SPEAKING = "CANDIDATE_SPEAKING"
    CANDIDATE_THINKING = "CANDIDATE_THINKING"
    FINALIZING_ANSWER = "FINALIZING_ANSWER"
    ANALYZING_ANSWER = "ANALYZING_ANSWER"
    GENERATING_NEXT_QUESTION = "GENERATING_NEXT_QUESTION"
    PAUSED = "PAUSED"
    COMPLETED = "COMPLETED"
    ERROR = "ERROR"


STATUS_LABELS: dict[InterviewState, str] = {
    InterviewState.INITIALIZING: "Connecting to interviewer...",
    InterviewState.CONNECTING: "Connecting to interviewer...",
    InterviewState.SESSION_READY: "Preparing your first question...",
    InterviewState.GENERATING_FIRST_QUESTION: "Preparing your first question...",
    InterviewState.AI_SPEAKING: "Alex is speaking",
    InterviewState.WAITING_FOR_CANDIDATE: "Listening to your answer",
    InterviewState.CANDIDATE_SPEAKING: "Listening to your answer",
    InterviewState.CANDIDATE_THINKING: "Listening (thinking pause)...",
    InterviewState.FINALIZING_ANSWER: "Processing your answer",
    InterviewState.ANALYZING_ANSWER: "Processing your answer",
    InterviewState.GENERATING_NEXT_QUESTION: "Preparing next question",
    InterviewState.PAUSED: "Interview paused",
    InterviewState.COMPLETED: "Interview completed",
    InterviewState.ERROR: "Connection or audio error",
}

LISTENING_STATES = {
    InterviewState.WAITING_FOR_CANDIDATE,
    InterviewState.CANDIDATE_SPEAKING,
    InterviewState.CANDIDATE_THINKING,
    InterviewState.FINALIZING_ANSWER,
    InterviewState.ANALYZING_ANSWER,
    InterviewState.GENERATING_NEXT_QUESTION,
}


def merge_transcript_segments(existing: str, addition: str) -> str:
    """Merge consecutive partial transcripts without duplicating overlapping boundary words."""
    a = existing.strip()
    b = addition.strip()
    if not a:
        return b
    if not b:
        return a
    if b.lower() in a.lower():
        return a

    a_words = a.split()
    b_words = b.split()
    max_overlap = min(6, len(a_words), len(b_words))
    overlap = 0
    for k in range(max_overlap, 0, -1):
        if [w.lower().strip(".,!?") for w in a_words[-k:]] == [w.lower().strip(".,!?") for w in b_words[:k]]:
            overlap = k
            break
    merged = a_words + b_words[overlap:]
    return " ".join(merged)


@dataclass
class AnswerBuffer:
    question_id: int | str = ""
    answer_id: str = field(default_factory=lambda: uuid.uuid4().hex[:10])
    speech_segments: list[bytes] = field(default_factory=list)
    partial_transcript: str = ""
    final_transcript: str = ""
    last_speech_timestamp: float = 0.0
    speech_duration_ms: float = 0.0
    silence_duration_ms: float = 0.0
    is_answer_complete: bool = False
    is_candidate_speaking: bool = False
    revision: int = 0

    def to_dict(self) -> dict[str, Any]:
        return {
            "questionId": self.question_id,
            "answerId": self.answer_id,
            "speechSegments": len(self.speech_segments),
            "partialTranscript": self.partial_transcript,
            "finalTranscript": self.final_transcript,
            "lastSpeechTimestamp": self.last_speech_timestamp,
            "speechDuration": round(self.speech_duration_ms / 1000.0, 2),
            "silenceDuration": round(self.silence_duration_ms / 1000.0, 2),
            "isAnswerComplete": self.is_answer_complete,
            "isCandidateSpeaking": self.is_candidate_speaking,
        }


class InterviewTurnManager:
    """Manages interview state transitions, multi-segment answer accumulation, and adaptive silence."""

    def __init__(
        self,
        normal_pause_ms: int = 1500,
        thinking_pause_ms: int = 3000,
        eval_silence_ms: int = 3200,
        incomplete_extension_ms: int = 5800,
        max_silence_ms: int = 7000,
    ) -> None:
        self.normal_pause_ms = normal_pause_ms
        self.thinking_pause_ms = thinking_pause_ms
        self.eval_silence_ms = eval_silence_ms
        self.incomplete_extension_ms = incomplete_extension_ms
        self.max_silence_ms = max_silence_ms

        self.state: InterviewState = InterviewState.INITIALIZING
        self.first_question_delivered: bool = False
        self.answer = AnswerBuffer()
        self._last_eval_rev = -1

    def set_state(self, new_state: InterviewState) -> InterviewState:
        self.state = new_state
        return self.state

    def can_accept_candidate_audio(self) -> bool:
        """Never accept candidate speech or enter ANALYZING_ANSWER before first question is delivered."""
        if not self.first_question_delivered:
            return False
        return self.state in LISTENING_STATES

    def start_new_question(self, question_id: int | str) -> None:
        self.first_question_delivered = True
        self.answer = AnswerBuffer(question_id=question_id)
        self._last_eval_rev = -1

    def on_speech_segment(self, pcm_bytes: bytes, duration_ms: float) -> None:
        """Append a completed VAD speech chunk to the continuous answer accumulator."""
        if not pcm_bytes or not self.can_accept_candidate_audio():
            return
        self.answer.speech_segments.append(pcm_bytes)
        self.answer.speech_duration_ms += duration_ms
        self.answer.last_speech_timestamp = time.monotonic()
        self.answer.silence_duration_ms = 0.0
        self.answer.is_candidate_speaking = False
        self.answer.revision += 1

    def on_active_speech_frame(self, frame_ms: float) -> None:
        if not self.can_accept_candidate_audio():
            return
        self.answer.is_answer_complete = False
        self.answer.is_candidate_speaking = True
        self.answer.silence_duration_ms = 0.0
        self.answer.last_speech_timestamp = time.monotonic()
        self.answer.speech_duration_ms += frame_ms
        if self.state in LISTENING_STATES:
            self.set_state(InterviewState.CANDIDATE_SPEAKING)

    def on_silence_frame(self, frame_ms: float) -> str:
        """Advance silence timer and return action: 'wait' | 'evaluate' | 'finalize'."""
        if self.answer.is_answer_complete or not self.can_accept_candidate_audio():
            return "wait"
        if not self.answer.speech_segments and self.answer.speech_duration_ms < 200:
            return "wait"

        self.answer.is_candidate_speaking = False
        self.answer.silence_duration_ms += frame_ms
        sil = self.answer.silence_duration_ms

        if sil < self.normal_pause_ms:
            return "wait"

        if sil < self.thinking_pause_ms:
            if self.state == InterviewState.CANDIDATE_SPEAKING:
                self.set_state(InterviewState.CANDIDATE_THINKING)
            if self.answer.partial_transcript and is_explicit_completion(self.answer.partial_transcript):
                return "finalize"
            return "wait"

        if sil < self.eval_silence_ms:
            self.set_state(InterviewState.CANDIDATE_THINKING)
            return "wait"

        if self._last_eval_rev != self.answer.revision:
            self._last_eval_rev = self.answer.revision
            return "evaluate"

        if sil >= self.max_silence_ms:
            return "finalize"

        if self.answer.partial_transcript:
            if is_explicit_completion(self.answer.partial_transcript):
                return "finalize"
            incomplete, _ = is_thought_incomplete(self.answer.partial_transcript)
            if not incomplete and sil >= self.eval_silence_ms + 400:
                return "finalize"
            if incomplete and sil >= self.incomplete_extension_ms:
                return "finalize"

        return "wait"
