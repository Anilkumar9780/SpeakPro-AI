"""Semantic end-of-turn detection combining VAD silence, partial transcript, and completeness."""

from __future__ import annotations

import re

INCOMPLETE_ENDINGS = {
    "a", "an", "the", "my", "your", "his", "her", "our", "their", "this", "that",
    "is", "are", "was", "were", "am", "be", "been", "being",
    "to", "for", "of", "in", "on", "at", "by", "with", "from", "about", "into",
    "and", "or", "but", "so", "because", "if", "when", "while", "although", "though",
    "which", "who", "where", "actually", "basically", "like", "umm", "uh",
}

INCOMPLETE_PHRASE_PATTERNS = (
    r"\bactually,?\s+we\s+are\s+using$",
    r"\bthe\s+main\s+reason\s+is$",
    r"\bfirst\s+of\s+all$",
    r"\bafter\s+that\s+we$",
    r"\bfor\s+example$",
    r"\bsuppose\s+we\s+have$",
    r"\bthere\s+are\s+(?:two|three|multiple|several)\s+reasons$",
    r"\blet\s+me\s+think$",
    r"\bwhat\s+happens\s+is$",
    r"\bwhenever\s+the\b.*$",
)

COMPLETION_PHRASE_PATTERNS = (
    r"\bthat'?s\s+all(?:\s+from\s+my\s+side)?[.!]?$",
    r"\bthat\s+is\s+my\s+answer[.!]?$",
    r"\bthat'?s\s+it(?:\s+from\s+my\s+side)?[.!]?$",
    r"\bi\s+think\s+that\s+covers\s+everything[.!]?$",
    r"\bthat'?s\s+how\s+we\s+implemented\s+it[.!]?$",
)


def is_explicit_completion(transcript: str) -> bool:
    """Detect explicit spoken completion phrases in context."""
    clean = transcript.strip().lower()
    if not clean:
        return False
    return any(re.search(pat, clean) for pat in COMPLETION_PHRASE_PATTERNS)


def is_thought_incomplete(partial_transcript: str) -> tuple[bool, str]:
    """Determine if a partial transcript appears grammatically/semantically incomplete."""
    clean = partial_transcript.strip()
    if not clean:
        return False, "empty"

    if is_explicit_completion(clean):
        return False, "explicit_completion"

    if clean.endswith(("...", "…", ",", "-", "—")):
        return True, "trailing_punctuation"

    lower = clean.lower().rstrip(".!? ")
    for pat in INCOMPLETE_PHRASE_PATTERNS:
        if re.search(pat, lower):
            return True, f"incomplete_phrase:{pat}"

    words = re.findall(r"[A-Za-z']+", clean.lower())
    if not words:
        return False, "no_words"

    last_word = words[-1]
    if last_word in INCOMPLETE_ENDINGS:
        return True, f"incomplete_trailing_word:{last_word}"

    if len(words) <= 2 and not clean.endswith((".", "!", "?")):
        if words[0] in ("yesterday", "today", "actually", "well", "so", "because"):
            return True, "short_opening_fragment"

    return False, "complete"
