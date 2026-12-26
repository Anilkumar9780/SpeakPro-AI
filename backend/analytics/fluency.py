"""Fluency, hesitation, and speech pattern analysis from real transcript and timing data."""

from __future__ import annotations

import re
from typing import Any

FILLER_PATTERNS = [
    r"\bumm+\b",
    r"\buhh+\b",
    r"\bahh+\b",
    r"\berr+\b",
    r"\bactually\b",
    r"\bbasically\b",
    r"\blike\b",
    r"\byou know\b",
    r"\bi mean\b",
]


def analyze_fluency(
    transcript: str,
    duration_seconds: float,
    word_timestamps: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Compute real speech indicators without fabricating confidence or pronunciation scores."""
    text = transcript.strip()
    words = re.findall(r"[A-Za-z0-9']+", text)
    word_count = len(words)

    wpm = round((word_count / duration_seconds) * 60, 1) if duration_seconds > 0.2 and word_count > 0 else 0.0

    lowered = text.lower()
    filler_breakdown: dict[str, int] = {}
    total_fillers = 0
    for pattern in FILLER_PATTERNS:
        matches = re.findall(pattern, lowered)
        if matches:
            label = matches[0]
            filler_breakdown[label] = filler_breakdown.get(label, 0) + len(matches)
            total_fillers += len(matches)

    repeated_words: list[str] = []
    for i in range(1, len(words)):
        if words[i].lower() == words[i - 1].lower():
            repeated_words.append(words[i].lower())

    unique_words = len({w.lower() for w in words})
    vocab_diversity = round(unique_words / word_count, 2) if word_count > 0 else 0.0

    sentences = [s.strip() for s in re.split(r"[.!?]+", text) if s.strip()]
    avg_sentence_length = round(word_count / len(sentences), 1) if sentences else float(word_count)

    # Real pause calculation when word timestamps are available
    pause_count = 0
    long_pause_count = 0
    avg_pause_sec = 0.0
    if word_timestamps and len(word_timestamps) > 1:
        pauses: list[float] = []
        for idx in range(1, len(word_timestamps)):
            prev_end = float(word_timestamps[idx - 1].get("end", 0.0))
            curr_start = float(word_timestamps[idx].get("start", 0.0))
            gap = max(0.0, curr_start - prev_end)
            if gap >= 0.35:
                pauses.append(gap)
                if gap >= 1.2:
                    long_pause_count += 1
        pause_count = len(pauses)
        avg_pause_sec = round(sum(pauses) / len(pauses), 2) if pauses else 0.0

    suggestions: list[str] = []
    if wpm > 0 and wpm < 95:
        suggestions.append("Your speaking pace is measured (<95 WPM). Try linking short phrases together to build rhythm.")
    elif wpm > 165:
        suggestions.append("You are speaking quite fast (>165 WPM). Pausing briefly after key points improves clarity.")
    if total_fillers >= 2:
        top_filler = max(filler_breakdown, key=filler_breakdown.get)
        suggestions.append(f"Noticeable filler usage ('{top_filler}'). Replace fillers with a silent 0.5s breath.")
    if repeated_words:
        suggestions.append(f"Repeated words detected ({', '.join(set(repeated_words))}). Slow down slightly to plan the next clause.")
    if word_count > 0 and avg_sentence_length < 6:
        suggestions.append("Try expanding short answers with 'because', 'for example', or 'which means'.")
    if not suggestions and word_count > 0:
        suggestions.append("Steady pace and clean phrasing. Keep practicing longer multi-sentence explanations.")

    return {
        "word_count": word_count,
        "duration_seconds": round(duration_seconds, 2),
        "wpm": wpm,
        "filler_count": total_fillers,
        "filler_breakdown": filler_breakdown,
        "repeated_words": repeated_words,
        "vocab_diversity": vocab_diversity,
        "avg_sentence_length": avg_sentence_length,
        "pause_count": pause_count,
        "long_pause_count": long_pause_count,
        "avg_pause_sec": avg_pause_sec,
        "suggestions": suggestions,
    }
