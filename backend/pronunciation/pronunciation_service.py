"""Pronunciation trainer tailored for Hindi-speaking software developers."""

from __future__ import annotations

import re
from typing import Any


PRONUNCIATION_DRILLS: list[dict[str, Any]] = [
    {
        "id": "vw-1",
        "focus_area": "V and W",
        "title": "V vs W Minimal Pairs",
        "tip": "For 'V', touch your upper teeth gently to your lower lip. For 'W', round your lips without touching teeth.",
        "hindi_tip": "'V' बोलते समय ऊपर के दाँत निचले होंठ को हल्का छुएँ। 'W' के लिए होंठ गोल करें।",
        "words": [
            {"word": "vine / wine", "syllables": "vine | wine", "stress": "single-syllable"},
            {"word": "vest / west", "syllables": "vest | west", "stress": "single-syllable"},
            {"word": "verify / workflow", "syllables": "VER-i-fy | WORK-flow", "stress": "first syllable"},
        ],
        "sentence": "We will verify the version workflow before Wednesday.",
    },
    {
        "id": "th-1",
        "focus_area": "TH sounds",
        "title": "Voiced & Voiceless TH",
        "tip": "Place the tip of your tongue lightly between your teeth instead of using 'त' (t) or 'द' (d).",
        "hindi_tip": "जीभ की नोक को दाँतों के बीच हल्का रखकर बोलें, 'त' या 'द' की तरह नहीं।",
        "words": [
            {"word": "think", "syllables": "think", "stress": "voiceless TH"},
            {"word": "though", "syllables": "though", "stress": "voiced TH"},
            {"word": "throughput", "syllables": "THROUGH-put", "stress": "THROUGH"},
        ],
        "sentence": "I think these three threads improve throughput.",
    },
    {
        "id": "ssh-1",
        "focus_area": "S and SH",
        "title": "S vs SH Distinction",
        "tip": "Keep your tongue behind your teeth for 'S'. Pull it slightly back and round lips for 'SH'.",
        "hindi_tip": "'S' के लिए जीभ दाँतों के पास रखें, 'SH' के लिए जीभ थोड़ा पीछे और होंठ गोल करें।",
        "words": [
            {"word": "sip / ship", "syllables": "sip | ship", "stress": "single-syllable"},
            {"word": "save / shave", "syllables": "save | shave", "stress": "single-syllable"},
            {"word": "session / shell", "syllables": "SES-sion | shell", "stress": "SES"},
        ],
        "sentence": "She shared a secure session script on the shell.",
    },
    {
        "id": "vowel-1",
        "focus_area": "Short and long vowels",
        "title": "Short vs Long Vowel Length",
        "tip": "Hold long vowels slightly longer ('sheep', 'leave') vs crisp short vowels ('ship', 'live').",
        "hindi_tip": "लंबे स्वर ('sheep', 'leave') को थोड़ा खींचकर और छोटे स्वर ('ship', 'live') को जल्दी बोलें।",
        "words": [
            {"word": "ship / sheep", "syllables": "ship | sheep", "stress": "short vs long /i/"},
            {"word": "live / leave", "syllables": "live | leave", "stress": "short vs long /i/"},
            {"word": "pull / pool", "syllables": "pull | pool", "stress": "short vs long /u/"},
        ],
        "sentence": "Please leave the live build running on the pool.",
    },
    {
        "id": "end-1",
        "focus_area": "Ending consonants",
        "title": "Clear Ending Consonants",
        "tip": "Pronounce final -ed, -t, -d, and -s clearly so past tense and plurals are unmistakable.",
        "hindi_tip": "शब्दों के अंत में आने वाले -ed, -t, -d, -s को स्पष्ट बोलें।",
        "words": [
            {"word": "deployed", "syllables": "de-PLOYED", "stress": "PLOYED"},
            {"word": "fixed", "syllables": "fixed", "stress": "ends with /t/"},
            {"word": "requests", "syllables": "re-QUESTS", "stress": "QUESTS"},
        ],
        "sentence": "We fixed the bugs and deployed the updated endpoints.",
    },
    {
        "id": "stress-1",
        "focus_area": "Word stress",
        "title": "Developer Word Stress",
        "tip": "Stress the capitalized syllable for natural international rhythm.",
        "hindi_tip": "बड़े अक्षरों वाले हिस्से पर हल्का ज़ोर देकर बोलें।",
        "words": [
            {"word": "de-VEL-op-ment", "syllables": "de-VEL-op-ment", "stress": "2nd syllable"},
            {"word": "ar-chi-TEC-ture", "syllables": "ar-chi-TEC-ture", "stress": "3rd syllable"},
            {"word": "a-SYN-chro-nous", "syllables": "a-SYN-chro-nous", "stress": "2nd syllable"},
        ],
        "sentence": "Asynchronous architecture improves development scalability.",
    },
]


def evaluate_pronunciation_from_audio(
    target_text: str,
    stt_result: dict[str, Any],
) -> dict[str, Any]:
    """Evaluate intelligibility using actual Faster-Whisper word probabilities and alignment.
    Does not fabricate phoneme scores or penalize Indian accent.
    """
    transcript = stt_result.get("text", "").strip()
    words_meta = stt_result.get("words", [])
    duration_sec = float(stt_result.get("duration_sec", 0.0))
    avg_conf = stt_result.get("avg_confidence")

    target_tokens = re.findall(r"[a-zA-Z']+", target_text.lower())
    spoken_tokens = re.findall(r"[a-zA-Z']+", transcript.lower())

    missing_or_mismatched = [w for w in target_tokens if w not in spoken_tokens]
    uncertain_words = [
        w["word"] for w in words_meta if float(w.get("probability", 1.0)) < 0.65
    ]

    word_count = len(spoken_tokens)
    wpm = round((word_count / duration_sec) * 60, 1) if duration_sec > 0.2 and word_count > 0 else 0.0

    notes: list[str] = []
    if not transcript:
        notes.append("No clear speech was captured. Check your microphone and speak slightly closer.")
    else:
        if missing_or_mismatched:
            notes.append(
                f"Words not clearly matched by speech recognition: {', '.join(missing_or_mismatched[:6])}. "
                "(Note: this can reflect either pronunciation clarity or ASR uncertainty.)"
            )
        if uncertain_words:
            notes.append(
                f"Low ASR recognition certainty on: {', '.join(uncertain_words[:5])}. Try articulating ending consonants and stressed syllables clearly."
            )
        if not missing_or_mismatched and not uncertain_words:
            notes.append("All target words were recognized clearly and intelligibly!")

    return {
        "target_text": target_text,
        "transcript": transcript,
        "duration_sec": duration_sec,
        "speech_rate_wpm": wpm,
        "avg_recognition_confidence": avg_conf,
        "mismatched_words": missing_or_mismatched,
        "uncertain_words": uncertain_words,
        "word_timings": words_meta,
        "feedback": " ".join(notes),
        "disclaimer": "Based on local Whisper recognition certainty and word timing; Indian accent is never penalized.",
    }
