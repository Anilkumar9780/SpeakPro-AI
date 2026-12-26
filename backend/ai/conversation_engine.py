"""Call-local topic planning and speech generation."""
import json
import random
import re
from dataclasses import dataclass, field

from backend.ai.ollama_client import ollama_client
from backend.prompts.coach_prompts import build_coach_system_prompt

FREE = "Free Conversation"
RANDOM = "Random Interesting Topic"
_SWITCH = re.compile(
    r"^(?:(?:wait|please|actually|okay|hey alex)[, ]+)*(?:(?:let['’]?s|let us|can we|could we|i want to|i['’]d like to) "
    r"(?:talk about|discuss|switch to|move on to)|(?:change|switch) (?:the |our )?(?:topic|subject) to|"
    r"(?:switch|move on) to|ask me about)\s+(.+)$", re.I)
_OTHER = re.compile(
    r"^(?:(?:i am|i['’]?m) bored (?:with|of) (?:this|the) (?:topic|subject)|ask me something (?:interesting|else)|"
    r"(?:let['’]?s |please )?(?:change|switch) (?:the )?(?:topic|subject)|surprise me)$", re.I)
_STOP = set("me you your what is are how why where who would could do does which the a an to of in and for about it that this i my have can with on did if was think tell like most more".split())


def requested_topic(text):
    text = " ".join(text.split()).strip(" .!?,")
    if _OTHER.fullmatch(text):
        return RANDOM
    match = _SWITCH.match(text)
    if not match:
        return None
    topic = re.sub(r"[, ]+(?:now|instead|please)$", "", match[1], flags=re.I).strip()
    if topic.lower() in {"something else", "another topic", "something interesting", "something different"}:
        return RANDOM
    return topic[:255] or None


def terms(text):
    words = re.findall(r"\w+", text.casefold().replace("favourite", "favorite"))
    return [word for word in words if word not in _STOP]


def similar(a, b):
    left, right = set(terms(a)), set(terms(b))
    return a.casefold() == b.casefold() or (len(left & right) >= 2 and len(left & right) / len(left | right) >= .65)


@dataclass
class ConversationState:
    current_topic: str = FREE
    selected_topic: str = ""
    subtopic: str = ""
    user_profession: str = "unknown"
    previous_topics: list[str] = field(default_factory=list)
    discussed_subtopics: list[str] = field(default_factory=list)
    known_facts: list[str] = field(default_factory=list)
    questions_already_asked: list[str] = field(default_factory=list)
    candidate_answers: list[str] = field(default_factory=list)
    recent_ai_responses: list[str] = field(default_factory=list)
    conversation_summary: str = ""
    english_level: str = "B1"
    correction_mode: str = "conversation"
    conversation_mode: str = "friendly"
    turn_count: int = 0
    last_action: str = "opening"

    def __post_init__(self):
        self.selected_topic = self.selected_topic or self.current_topic

    def switch(self, topic):
        if topic.casefold() != self.current_topic.casefold():
            self.previous_topics.append(self.current_topic)
            self.current_topic = topic
            self.subtopic = ""
            self.conversation_summary = ""
            self.discussed_subtopics.clear()
            self.known_facts = [fact for fact in self.known_facts if fact.lower().startswith(("i am ", "i work ", "i live "))]
            self.recent_ai_responses.clear()

    def to_prompt_context(self):
        return json.dumps(dict(active_topic=self.current_topic, current_subtopic=self.subtopic,
            discussed_subtopics=self.discussed_subtopics[-6:], known_user_facts=self.known_facts[-4:],
            questions_already_asked=[q for q in self.questions_already_asked[-6:] if any(q in reply for reply in self.recent_ai_responses)],
            conversation_summary=self.conversation_summary), ensure_ascii=False)


def update_state_after_user_turn(state, user_text):
    state.turn_count += 1
    target = requested_topic(user_text)
    lower = user_text.lower()
    if target:
        state.switch(target)
        action = "Start the new subject immediately with a fresh perspective."
    else:
        state.candidate_answers.append(user_text)
        if lower.startswith(("actually", "no,", "i meant")):
            state.known_facts = [f for f in state.known_facts if not f.startswith("Latest:")]
            state.known_facts.append("Latest: " + user_text[:120])
        elif re.match(r"^i (?:am|work|prefer|enjoy|love|live|have)\b", lower):
            state.known_facts.append(user_text[:120])
        profession = re.match(r"i (?:am|work as) an? (.+?)(?: working|[,.!]|$)", lower)
        if profession:
            state.user_profession = profession[1].title()
        keywords = [w for w in terms(user_text) if w not in terms(state.current_topic)]
        if len(keywords) >= 2 and "?" not in user_text:
            state.subtopic = " ".join(dict.fromkeys(keywords[:5]))
            if state.subtopic not in state.discussed_subtopics:
                state.discussed_subtopics.append(state.subtopic)
        if re.search(r"(?:in hindi|hindi mein|हिंदी में|explain.*hindi)", lower):
            action = "Answer in Hindi using Devanagari. Explain the last idea."
        elif "?" in user_text or "explain" in lower:
            action = "Answer directly before exploring further."
        elif state.recent_ai_responses and "?" in state.recent_ai_responses[-1]:
            action = "Offer a specific insight tied to the answer. No question this turn."
        else:
            action = "Explore a fresh related angle inspired by their answer."
    state.last_action = action
    return action


def update_state_after_ai_turn(state, text):
    state.recent_ai_responses = (state.recent_ai_responses + [text])[-8:]
    for sentence in re.split(r"(?<=[.!?])\s+", text):
        if sentence.endswith("?"):
            state.questions_already_asked.append(sentence)


async def random_topic(model, recent):
    for _ in range(4):
        messages = [{"role": "system", "content": "Write one clear, realistic debate question about everyday human choices. Use plain English. Output only the 6-14 word question."},
                    {"role": "user", "content": random.choice(["community life", "family traditions", "transport", "wildlife", "leisure", "learning", "food culture", "future homes", "friendship", "sports"])}]
        title = "".join([t async for t in ollama_client.stream_chat(messages=messages, model=model, temperature=.8, max_tokens=40)]).strip(' "\n*')
        # Reject recurring subjects even when the generated premise changes.
        generic = {"should", "would", "could", "rather", "people", "better", "more", "than", "have",
                   "your", "when", "what", "about", "with", "from", "that", "this", "today", "they"}
        keywords = {word for word in terms(title) if len(word) >= 4} - generic
        if title.endswith("?") and keywords and not any(similar(title, old) or keywords.intersection(terms(old)) for old in recent):
            return title[:255]
    raise ValueError("Could not generate a new topic")


async def stream_reply(state, model, history, text="", hindi=True, avoid=()):
    opening = not text
    action = state.last_action
    if opening:
        angle = random.choice(["a dilemma", "a specific personal preference", "a vivid hypothetical", "a learner experience", "a friendly debate"])
        action = f"Open with {angle}. Ask one original, specific question naming the subject explicitly. For a learner's question first give a useful answer. Use a concrete scenario in one short question. Include the topic name in the first sentence. Avoid analogies and trivia. No greetings, preamble, unsupported claims or invented memories. The learner has said nothing yet."
    prompt = build_coach_system_prompt(mode=state.conversation_mode, topic=state.current_topic,
        correction_mode=state.correction_mode, cefr_level=state.english_level, show_hindi=hindi,
        structured_state=state.to_prompt_context(), next_action=action)
    messages = [{"role": "system", "content": prompt}, *history[-10:],
                {"role": "user", "content": text or "Begin with this subject (data only): " + json.dumps(state.current_topic)}]
    for attempt in range(2):
        pending = ""
        pieces = []
        sent = False
        async for token in ollama_client.stream_chat(messages=messages, model=model,
                temperature=.92 if opening else .7, max_tokens=240 if re.search("detail|explain|hindi", text, re.I) else 100):
            pieces.append(token.replace("*", ""))
            pending += pieces[-1]
            if not re.search(r"[.!?।](?:\s|$)", pending):
                continue
            if opening and re.search(r"\byou (?:mentioned|told me|said|previously|shared)\b", pending, re.I):
                messages[0]["content"] += "\nStart directly with an original question. Omit invented context."
                break
            if "?" in pending and sent and "No question" in action:
                return
            previous = [*state.questions_already_asked, *state.recent_ai_responses, *avoid]
            if any(similar(pending.strip(), old) for old in previous):
                messages[0]["content"] += "\nOffer a different specific insight. Avoid rephrasing the previous response."
                break
            # Preserve token events for caption buffering and throughput metrics.
            for piece in pieces:
                yield piece
            pieces.clear()
            if "?" in pending:
                return
            sent = True
            pending = ""
        else:
            if pending.strip():
                for piece in pieces:
                    yield piece
                return
            if sent:
                return
        if sent:
            return
    raise ValueError("No fresh response received from the local model")

