"""Persistent local AI memory with SQLite and optional local Ollama embeddings."""

from __future__ import annotations

import math
from typing import Any

from sqlalchemy import desc
from sqlalchemy.orm import Session

from backend.ai.ollama_client import ollama_client
from backend.database.models import MemoryFact, MistakeRecord, UserProfile


def _cosine_similarity(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    if na == 0 or nb == 0:
        return 0.0
    return dot / (na * nb)


async def store_memory_fact(
    db: Session,
    category: str,
    fact_key: str,
    fact_value: str,
    model: str | None = None,
) -> MemoryFact:
    """Create or update a memory fact and compute a local embedding if Ollama supports it."""
    existing = (
        db.query(MemoryFact)
        .filter(MemoryFact.category == category, MemoryFact.fact_key == fact_key)
        .first()
    )
    embedding = await ollama_client.embed(f"{category}: {fact_key} - {fact_value}", model=model)

    if existing:
        existing.fact_value = fact_value
        if embedding:
            existing.embedding = embedding
        db.commit()
        db.refresh(existing)
        return existing

    fact = MemoryFact(
        category=category,
        fact_key=fact_key,
        fact_value=fact_value,
        embedding=embedding,
    )
    db.add(fact)
    db.commit()
    db.refresh(fact)
    return fact


async def build_relevant_memory_context(
    db: Session,
    query_text: str = "",
    limit: int = 5,
    model: str | None = None,
    use_embeddings: bool = True,
) -> str:
    """Retrieve profile, top recurring mistakes, and relevant memory facts."""
    lines: list[str] = []

    profile = db.query(UserProfile).first()
    if profile:
        lines.append(
            f"- User: {profile.name}, Profession: {profile.profession}, "
            f"Native: {profile.native_language}, Goals: {', '.join(profile.learning_goals or [])}"
        )

    recent_mistakes = (
        db.query(MistakeRecord)
        .filter(MistakeRecord.mastered.is_(False))
        .order_by(desc(MistakeRecord.occurrences), desc(MistakeRecord.last_seen_at))
        .limit(3)
        .all()
    )
    for m in recent_mistakes:
        lines.append(
            f"- Frequent mistake ({m.category}): '{m.original_sentence}' -> '{m.corrected_sentence}'"
        )

    facts = db.query(MemoryFact).order_by(desc(MemoryFact.updated_at)).all()
    if facts:
        query_emb = (
            await ollama_client.embed(query_text, model=model)
            if (query_text and use_embeddings)
            else None
        )
        scored: list[tuple[float, MemoryFact]] = []
        q_words = set(query_text.lower().split())
        for f in facts:
            if query_emb and f.embedding:
                score = _cosine_similarity(query_emb, f.embedding)
            else:
                f_words = set(f"{f.fact_key} {f.fact_value}".lower().split())
                score = float(len(q_words & f_words))
            scored.append((score, f))
        scored.sort(key=lambda item: item[0], reverse=True)
        for _, f in scored[:limit]:
            lines.append(f"- [{f.category}] {f.fact_key}: {f.fact_value}")

    return "\n".join(lines)


def export_all_memory(db: Session) -> dict[str, Any]:
    profile = db.query(UserProfile).first()
    facts = db.query(MemoryFact).order_by(desc(MemoryFact.updated_at)).all()
    mistakes = db.query(MistakeRecord).order_by(desc(MistakeRecord.last_seen_at)).all()

    return {
        "profile": {
            "name": profile.name if profile else "Developer",
            "native_language": profile.native_language if profile else "Hindi",
            "profession": profile.profession if profile else "Software Developer",
            "estimated_cefr": profile.estimated_cefr if profile else "B1",
            "learning_goals": profile.learning_goals if profile else [],
        },
        "facts": [
            {
                "id": f.id,
                "category": f.category,
                "fact_key": f.fact_key,
                "fact_value": f.fact_value,
                "updated_at": f.updated_at.isoformat(),
            }
            for f in facts
        ],
        "mistakes": [
            {
                "id": m.id,
                "category": m.category,
                "original": m.original_sentence,
                "corrected": m.corrected_sentence,
                "occurrences": m.occurrences,
                "mastered": m.mastered,
            }
            for m in mistakes
        ],
    }
