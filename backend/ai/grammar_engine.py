"""Grammar correction engine with accessible word-level diffs and Hindi explanations."""

from __future__ import annotations

import difflib
import json
import re
from typing import Any

from backend.ai.ollama_client import ollama_client


def compute_accessible_diff(original: str, corrected: str) -> list[dict[str, str]]:
    """Compute word-level diff tokens with explicit status for accessible UI rendering."""
    orig_words = original.split()
    corr_words = corrected.split()
    matcher = difflib.SequenceMatcher(None, orig_words, corr_words)
    tokens: list[dict[str, str]] = []

    for tag, i1, i2, j1, j2 in matcher.get_opcodes():
        if tag == "equal":
            for w in orig_words[i1:i2]:
                tokens.append({"text": w, "type": "equal"})
        elif tag == "replace":
            for w in orig_words[i1:i2]:
                tokens.append({"text": w, "type": "removed"})
            for w in corr_words[j1:j2]:
                tokens.append({"text": w, "type": "added"})
        elif tag == "delete":
            for w in orig_words[i1:i2]:
                tokens.append({"text": w, "type": "removed"})
        elif tag == "insert":
            for w in corr_words[j1:j2]:
                tokens.append({"text": w, "type": "added"})
    return tokens


async def analyze_grammar(
    sentence: str,
    model: str | None = None,
    include_hindi: bool = True,
) -> dict[str, Any]:
    """Analyze an English sentence using local Ollama and return structured correction."""
    clean = sentence.strip()
    if not clean:
        return {
            "has_errors": False,
            "original": clean,
            "corrected": clean,
            "professional": clean,
            "category": "none",
            "explanation_en": "",
            "explanation_hi": "",
            "practice_prompt": "",
            "diff_tokens": [],
        }

    system_msg = (
        "You are an expert English grammar analyst for Hindi-speaking software developers. "
        "Analyze the user's sentence for tenses, articles (a/an/the), prepositions, subject-verb agreement, "
        "word order, singular/plural, modals, conditionals, and natural professional phrasing. "
        "Return ONLY valid JSON with keys: "
        "has_errors (boolean), corrected (string), professional (string), category (string: one of tense, article, preposition, agreement, word_order, phrasing, none), "
        "explanation_en (string, concise 1-2 sentences), "
        "explanation_hi (string, concise 1 sentence in Hindi Devanagari script), "
        "practice_prompt (string, encouraging prompt asking user to repeat or try another example)."
    )

    user_msg = f'Analyze this sentence:\n"{clean}"'
    if not include_hindi:
        user_msg += "\nLeave explanation_hi as an empty string."

    try:
        raw, latency_ms = await ollama_client.chat(
            messages=[
                {"role": "system", "content": system_msg},
                {"role": "user", "content": user_msg},
            ],
            model=model,
            temperature=0.2,
            format_json=True,
        )
        parsed = json.loads(raw)
    except Exception as exc:
        return {
            "has_errors": False,
            "original": clean,
            "corrected": clean,
            "professional": clean,
            "category": "unavailable",
            "explanation_en": f"Local grammar model unavailable: {exc}",
            "explanation_hi": "",
            "practice_prompt": "",
            "diff_tokens": compute_accessible_diff(clean, clean),
            "llm_available": False,
        }

    corrected = str(parsed.get("corrected") or clean).strip()
    professional = str(parsed.get("professional") or corrected).strip()
    has_errors = bool(parsed.get("has_errors", corrected.lower() != clean.lower()))
    if re.sub(r"[^\w\s]", "", corrected.lower()) == re.sub(r"[^\w\s]", "", clean.lower()):
        has_errors = False

    return {
        "has_errors": has_errors,
        "original": clean,
        "corrected": corrected,
        "professional": professional,
        "category": str(parsed.get("category") or "grammar"),
        "explanation_en": str(parsed.get("explanation_en") or ""),
        "explanation_hi": str(parsed.get("explanation_hi") or "") if include_hindi else "",
        "practice_prompt": str(
            parsed.get("practice_prompt")
            or ("Try repeating the corrected sentence aloud." if has_errors else "Great sentence! Try using it in a longer follow-up.")
        ),
        "diff_tokens": compute_accessible_diff(clean, corrected),
        "latency_ms": latency_ms,
        "llm_available": True,
    }
