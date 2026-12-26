"""Tests for ConversationEngine, SemanticTurnDetector, 5 call styles, and 50-turn real Ollama benchmark."""

from __future__ import annotations

import asyncio
import statistics
import time

import psutil

from backend.ai.conversation_engine import (
    ConversationState,
    update_state_after_ai_turn,
    update_state_after_user_turn,
)
from backend.ai.ollama_client import ollama_client
from backend.prompts.coach_prompts import build_coach_system_prompt
from backend.speech.turn_detector import is_thought_incomplete


def test_semantic_end_of_turn_completeness() -> None:
    inc1, _ = is_thought_incomplete("Actually, the main reason is...")
    assert inc1 is True

    inc2, _ = is_thought_incomplete("Yesterday I was thinking about")
    assert inc2 is True

    inc3, _ = is_thought_incomplete("That is why I decided to leave my previous company.")
    assert inc3 is False


def test_conversation_state_updates_and_corrections() -> None:
    st = ConversationState()
    update_state_after_user_turn(st, "I am a frontend developer working on React.")
    assert st.user_profession == "Frontend Developer"
    assert st.current_topic == "Free Conversation"
    update_state_after_user_turn(st, "Wait, let's talk about cricket.")
    assert st.current_topic == "cricket"
    assert "Free Conversation" in st.previous_topics
    update_state_after_user_turn(st, "Actually, I meant Next.js instead of plain React.")
    assert st.current_topic == "cricket"
    assert any(f.startswith("Latest:") for f in st.known_facts)

    update_state_after_ai_turn(st, "What kind of Next.js performance issues did you hit?")
    assert "What kind of Next.js performance issues did you hit?" in st.questions_already_asked


def test_five_call_styles_prompts() -> None:
    for style in ("friendly", "professional", "interview", "teacher", "random"):
        p = build_coach_system_prompt(mode=style, structured_state=ConversationState(conversation_mode=style).to_prompt_context())
        assert "You are Alex" in p
        assert style in p.lower() or "Call Style:" in p


def test_50_turn_real_ollama_conversation_stability() -> None:
    """Run 50 consecutive conversational turns against real local Ollama with rolling state."""
    async def _run_50_turns():
        await ollama_client.warmup_chat("qwen3.5:4b")
        proc = psutil.Process()
        rss_start = proc.memory_info().rss

        state = ConversationState(conversation_mode="friendly", correction_mode="conversation")
        rolling_turns: list[dict[str, str]] = []
        call_summary = ""

        user_inputs = [
            "Hey Alex, today I was working on my personal project.",
            "It is an English learning app for Indian software developers.",
            "Mostly React and Next.js on the frontend, with FastAPI on the backend.",
            "Yes, I faced an unnecessary re-rendering issue in React.",
            "I used React DevTools profiler to find which component was re-rendering.",
            "Actually, wait—let's talk about cricket for a minute.",
            "Did you follow the recent test match series?",
            "I really enjoyed the bowling spells in the final session.",
            "By the way, I also have an international client meeting tomorrow.",
            "The client wants an update on why the API integration took two extra days.",
        ]

        ttft_list: list[float] = []
        total_list: list[float] = []
        banned_phrases = ("take your time", "do you need any help", "whenever you're ready", "how may i assist you")

        for turn_idx in range(50):
            u_text = user_inputs[turn_idx % len(user_inputs)]
            if len(rolling_turns) > 12:
                older = rolling_turns[:-8]
                rolling_turns = rolling_turns[-8:]
                call_summary = "Earlier: " + " | ".join(
                    t["content"][:50] for t in older if t["role"] == "user"
                )[-240:]

            action = update_state_after_user_turn(state, u_text)
            sys_prompt = build_coach_system_prompt(
                mode="friendly",
                topic=state.current_topic,
                correction_mode="conversation",
                call_summary=call_summary,
                structured_state=state.to_prompt_context(),
                next_action=action,
            )

            msgs = [{"role": "system", "content": sys_prompt}, *rolling_turns[-10:], {"role": "user", "content": u_text}]
            t0 = time.perf_counter()
            first_tok = None
            reply = ""
            async for tok in ollama_client.stream_chat(msgs, model="qwen3.5:4b", temperature=0.7, max_tokens=85):
                if first_tok is None:
                    first_tok = (time.perf_counter() - t0) * 1000
                reply += tok
            total_ms = (time.perf_counter() - t0) * 1000

            assert len(reply.strip()) > 3
            low_rep = reply.lower()
            for banned in banned_phrases:
                assert banned not in low_rep, f"Banned phrase '{banned}' found in turn {turn_idx}: {reply}"

            ttft_list.append(first_tok or total_ms)
            total_list.append(total_ms)
            update_state_after_ai_turn(state, reply)
            rolling_turns.append({"role": "user", "content": u_text})
            rolling_turns.append({"role": "assistant", "content": reply.strip()})

        rss_end = proc.memory_info().rss
        ttft_sorted = sorted(ttft_list)
        tot_sorted = sorted(total_list)
        p95_idx = int(0.95 * (len(ttft_sorted) - 1))
        print(
            f"\n[50-TURN BENCHMARK] turns=50 "
            f"TTFT_median={statistics.median(ttft_list):.1f}ms TTFT_p95={ttft_sorted[p95_idx]:.1f}ms "
            f"TOTAL_median={statistics.median(total_list):.1f}ms TOTAL_p95={tot_sorted[p95_idx]:.1f}ms "
            f"RSS_delta_mb={(rss_end - rss_start) / (1024*1024):.1f}"
        )
        assert (rss_end - rss_start) < 150 * 1024 * 1024

    asyncio.run(_run_50_turns())

def test_topic_switches_and_local_context():
    from backend.ai.conversation_engine import requested_topic, RANDOM, similar
    for phrase in ("Let's talk about something else.", "I am bored with this topic.", "Ask me something interesting."):
        assert requested_topic(phrase) == RANDOM
    assert requested_topic("Change the topic to cricket.") == "cricket"
    assert requested_topic("Can we discuss business now?") == "business"
    assert requested_topic("Let's discuss movies instead.") == "movies"
    assert requested_topic("We watched movies on our trip to India.") is None
    first = ConversationState(current_topic="Cricket")
    update_state_after_user_turn(first, "My friend makes movies about players.")
    assert first.current_topic == "Cricket"
    update_state_after_user_turn(first, "Explain in Hindi.")
    assert first.current_topic == "Cricket"
    update_state_after_user_turn(first, "Let's talk about travel.")
    assert first.current_topic == "travel" and first.selected_topic == "Cricket"
    assert "players" not in first.to_prompt_context()
    assert not ConversationState().candidate_answers
    assert similar("Who is your favorite player?", "Tell me your favourite player?")
