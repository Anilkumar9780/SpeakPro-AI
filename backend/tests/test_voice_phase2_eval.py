"""Phase 4, 5, and 6 verification: Voices/Speeds, 50-Turn Quality Eval, and Hindi/Hinglish STT."""

from __future__ import annotations

import asyncio
import json
import statistics
import time

from backend.ai.conversation_engine import (
    ConversationState,
    update_state_after_ai_turn,
    update_state_after_user_turn,
)
from backend.ai.ollama_client import ollama_client
from backend.prompts.coach_prompts import build_coach_system_prompt
from backend.speech.stt_service import stt_service
from backend.speech.tts_service import tts_service


def test_phase4_all_voices_and_speeds_benchmark() -> None:
    tts_service.warmup()
    sentence = "That sounds interesting. How did you get started with software development?"
    voices = ["af_heart", "af_bella", "af_nicole", "am_adam", "am_michael"]
    speeds = [0.90, 0.95, 1.00, 1.05, 1.10]

    print("\n[PHASE 4 VOICES]")
    for v in voices:
        wav, eng, ms = tts_service.synthesize_wav(sentence, speed=1.0, voice=v)
        assert wav[:4] == b"RIFF"
        assert len(wav) > 10000
        print(f"  voice={v} engine={eng} latency={ms}ms wav_bytes={len(wav)}")

    print("[PHASE 4 SPEEDS (af_heart)]")
    for sp in speeds:
        wav, eng, ms = tts_service.synthesize_wav(sentence, speed=sp, voice="af_heart")
        assert wav[:4] == b"RIFF"
        print(f"  speed={sp:.2f}x latency={ms}ms wav_bytes={len(wav)}")


def test_phase5_conversation_quality_50_turns() -> None:
    async def _run():
        await ollama_client.warmup_chat("qwen3.5:4b")
        st = ConversationState(conversation_mode="friendly", correction_mode="conversation")
        rolling: list[dict[str, str]] = []

        turns = [
            "Hey Alex, I am developing an AI application.",
            "Actually, I want to help people improve their English.",
            "I am adding real-time voice calls.",
            "We are focusing on natural conversation first.",
            "What do you think makes a voice AI feel like a real friend?",
            "Yeah, latency is my biggest challenge right now.",
            "By the way, I am a full stack developer using React and FastAPI.",
            "Yesterday I went to a client meeting and got nervous.",
            "The client asked about our deployment timeline.",
            "Wait, let's switch topics—did you watch the cricket match?",
            "Actually, I meant the T20 match last night, not the test match.",
            "Do you think remote work is better than working from an office?",
            "Short answer: yes.",
            "Earlier I mentioned my AI app—should I launch it on Android first or Web?",
            "Also, mujhe Hindi mein samjhao ki 'although' aur 'even though' mein kya difference hai.",
        ]

        banned = (
            "take your time",
            "that's a great question",
            "do you need any help",
            "how can i assist you",
            "whenever you are ready",
            "that's amazing",
        )
        question_turns = 0
        examples = []

        for idx in range(50):
            u = turns[idx % len(turns)]
            action = update_state_after_user_turn(st, u)
            sys_p = build_coach_system_prompt(
                mode="friendly",
                topic=st.current_topic,
                correction_mode="conversation",
                structured_state=st.to_prompt_context(),
                next_action=action,
            )
            msgs = [{"role": "system", "content": sys_p}, *rolling[-10:], {"role": "user", "content": u}]
            reply = ""
            async for tok in ollama_client.stream_chat(msgs, model="qwen3.5:4b", temperature=0.7, max_tokens=75):
                reply += tok
            reply = reply.strip()
            assert len(reply) > 3
            low = reply.lower()
            for b in banned:
                assert b not in low, f"Banned phrase '{b}' in turn {idx}: {reply}"
            if "?" in reply:
                question_turns += 1
            if idx in (0, 1, 2, 10, 13, 14):
                examples.append({"turn": idx + 1, "user": u, "alex": reply})
            update_state_after_ai_turn(st, reply)
            rolling.append({"role": "user", "content": u})
            rolling.append({"role": "assistant", "content": reply})

        print(f"\n[PHASE 5 QUALITY] turns=50 question_ratio={question_turns}/50")
        for ex in examples:
            print(f"  T{ex['turn']} U: {ex['user']}\n       A: {ex['alex']}")

    asyncio.run(_run())


def test_phase6_hinglish_llm_understanding() -> None:
    async def _run():
        samples = [
            "I am working on a React application.",
            "Mujhe English speaking improve karni hai.",
            "Actually mujhe client meeting mein problem hoti hai.",
        ]
        st = ConversationState(conversation_mode="friendly")
        for s in samples:
            sys_p = build_coach_system_prompt(mode="friendly", structured_state=st.to_prompt_context())
            reply, ms = await ollama_client.chat(
                [{"role": "system", "content": sys_p}, {"role": "user", "content": s}],
                model="qwen3.5:4b",
                temperature=0.6,
            )
            assert len(reply) > 5
            print(f"\n[PHASE 6 HINGLISH] U: {s} -> Alex ({ms}ms): {reply}")

    asyncio.run(_run())
