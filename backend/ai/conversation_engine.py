"""Structured conversation state and adaptive action planner for FlexSpeak AI (Alex)."""

from __future__ import annotations

import json
import re
from dataclasses import asdict, dataclass, field
from typing import Any


@dataclass
class ConversationState:
    current_topic: str = "Daily Life"
    subtopic: str = "General"
    user_profession: str = "unknown"
    conversation_goal: str = "English Communication"
    previous_topics: list[str] = field(default_factory=list)
    known_facts: list[str] = field(default_factory=list)
    questions_already_asked: list[str] = field(default_factory=list)
    unresolved_points: list[str] = field(default_factory=list)
    english_level: str = "B1"
    correction_mode: str = "natural"
    conversation_mode: str = "friendly"
    turn_count: int = 0
    last_action: str = "greeting"

    def to_prompt_context(self) -> str:
        compact = {
            "current_topic": self.current_topic,
            "subtopic": self.subtopic,
            "user_profession": self.user_profession,
            "conversation_goal": self.conversation_goal,
            "previous_topics": self.previous_topics[-5:],
            "known_facts": self.known_facts[-8:],
            "questions_already_asked": self.questions_already_asked[-6:],
            "unresolved_points": self.unresolved_points[-3:],
            "english_level": self.english_level,
            "correction_mode": self.correction_mode,
            "conversation_mode": self.conversation_mode,
        }
        return json.dumps(compact, ensure_ascii=False)


TOPIC_KEYWORDS: dict[str, tuple[str, str]] = {
    "next.js": ("Software Development", "Next.js"),
    "react": ("Software Development", "React"),
    "frontend": ("Software Development", "Frontend Engineering"),
    "backend": ("Software Development", "Backend & APIs"),
    "api": ("Software Development", "API Integration"),
    "interview": ("Career & Interviews", "Technical Interview"),
    "startup": ("Business & Startups", "Startup Ideas"),
    "subscription": ("Business & Startups", "Monetization"),
    "client": ("Professional Communication", "Client Meetings"),
    "cricket": ("Sports", "Cricket"),
    "movie": ("Entertainment", "Movies"),
    "travel": ("Daily Life", "Travel"),
    "food": ("Daily Life", "Food"),
    "hindi": ("Language Learning", "Hindi-to-English"),
}


def choose_conversational_action(state: ConversationState, user_text: str) -> str:
    """Dynamically select the next conversational move based on user input & state."""
    lower = user_text.lower().strip()
    words = lower.split()

    if any(k in lower for k in ("explain", "what is", "how does", "hindi mein", "meaning")):
        return "explain_concept"
    if any(k in lower for k in ("what do you think", "your opinion", "do you agree")):
        return "share_opinion"
    if len(words) <= 3:
        return "explore_detail"
    if state.turn_count % 4 == 3:
        # Avoid asking a question on every single turn; sometimes share an observation
        return "share_observation"
    if state.correction_mode == "instant":
        return "gentle_correction_and_followup"
    return "ask_relevant_followup"


def update_state_after_user_turn(state: ConversationState, user_text: str) -> str:
    """Update ConversationState deterministically from user utterance (never inventing facts)."""
    lower = user_text.lower()
    state.turn_count += 1

    # Detect profession if explicitly stated
    prof_match = re.search(
        r"\bi(?:'m| am) (?:a |an )?([a-z]+ (?:developer|engineer|designer|manager|student))\b",
        lower,
    )
    if prof_match:
        state.user_profession = prof_match.group(1).title()

    # Detect explicit corrections ("actually I work on...", "no, I meant...")
    if lower.startswith(("actually", "no,", "i mean", "sorry, i meant")):
        state.known_facts = [
            f for f in state.known_facts if not f.startswith("Latest:")
        ]
        state.known_facts.append(f"Latest: {user_text.strip()[:120]}")
    elif len(user_text.split()) >= 4:
        fact_snippet = user_text.strip()[:110]
        if fact_snippet not in state.known_facts:
            state.known_facts.append(fact_snippet)

    # Detect topic shifts
    for kw, (topic, subtopic) in TOPIC_KEYWORDS.items():
        if kw in lower:
            if state.current_topic != topic and state.current_topic not in state.previous_topics:
                state.previous_topics.append(state.current_topic)
            state.current_topic = topic
            state.subtopic = subtopic
            break

    action = choose_conversational_action(state, user_text)
    state.last_action = action
    return action


def update_state_after_ai_turn(state: ConversationState, ai_text: str) -> None:
    """Track questions Alex actually asked so they are never repeated."""
    sentences = re.split(r"(?<=[.!?])\s+", ai_text.strip())
    for s in sentences:
        if s.endswith("?"):
            q = s.strip()
            if q not in state.questions_already_asked:
                state.questions_already_asked.append(q)
