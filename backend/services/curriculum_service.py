"""Curriculum, practice scenarios, vocabulary seeding, spaced repetition, and 90-day roadmap."""

from __future__ import annotations

from datetime import datetime, timedelta, date
from typing import Any

from sqlalchemy.orm import Session

from backend.database.models import (
    AppSettingsModel,
    DailyActivity,
    LearningRoadmapItem,
    UserProfile,
    VocabularyItem,
)

PRACTICE_SCENARIOS: dict[str, list[dict[str, str]]] = {
    "daily": [
        {"id": "daily-intro", "title": "Introducing Yourself", "prompt": "Introduce yourself naturally to a new neighbor or international colleague."},
        {"id": "daily-day", "title": "Talking About Your Day", "prompt": "Describe how your morning went and your plans for the evening."},
        {"id": "daily-restaurant", "title": "At a Restaurant", "prompt": "Order food, ask about ingredients, and politely request the bill."},
        {"id": "daily-travel", "title": "Airport & Travel", "prompt": "Ask about boarding gates, baggage, or directions at an international airport."},
        {"id": "daily-phone", "title": "Phone Conversations", "prompt": "Handle a phone call to reschedule an appointment clearly."},
    ],
    "office": [
        {"id": "office-standup", "title": "Daily Standup Meeting", "prompt": "Give a crisp 60-second update: yesterday's progress, today's plan, and any blockers."},
        {"id": "office-blocker", "title": "Explaining a Blocker", "prompt": "Explain why a task is delayed without sounding defensive, and propose next steps."},
        {"id": "office-client", "title": "Client Status Meeting", "prompt": "Update an overseas client on sprint deliverables and timeline adjustments."},
        {"id": "office-disagree", "title": "Polite Disagreement", "prompt": "Politely disagree with a colleague's approach and suggest an alternative."},
        {"id": "office-leave", "title": "Requesting Leave", "prompt": "Ask your manager for two days off and explain your handover plan."},
    ],
    "developer": [
        {"id": "dev-pr", "title": "Code Review Discussion", "prompt": "Explain why you refactored a React component and respond to review feedback."},
        {"id": "dev-api", "title": "API Design Discussion", "prompt": "Discuss REST vs WebSocket trade-offs for a real-time feature with a backend engineer."},
        {"id": "dev-bug", "title": "Explaining a Production Bug", "prompt": "Walk your team through the root cause of a race condition and the fix."},
        {"id": "dev-arch", "title": "System Design Walkthrough", "prompt": "Explain a Next.js + FastAPI architecture, caching, and database choices."},
        {"id": "dev-sprint", "title": "Sprint Planning", "prompt": "Estimate story points and clarify acceptance criteria with your product manager."},
    ],
    "interview": [
        {"id": "int-tmay", "title": "Tell Me About Yourself", "prompt": "Deliver a structured 90-second developer introduction tailored to a remote role."},
        {"id": "int-star", "title": "STAR Behavioral Story", "prompt": "Describe a time you resolved a difficult conflict or tight deadline using STAR."},
        {"id": "int-project", "title": "Explaining Previous Projects", "prompt": "Deep-dive into your most impactful React/Node.js/Python project."},
        {"id": "int-weakness", "title": "Strengths & Weaknesses", "prompt": "Share a genuine growth area and how you are actively improving it."},
        {"id": "int-salary", "title": "Salary Negotiation", "prompt": "Discuss compensation expectations professionally with an international recruiter."},
    ],
    "confidence": [
        {"id": "conf-1min", "title": "One-Minute Impromptu Challenge", "prompt": "Speak continuously for 60 seconds about why software testing matters."},
        {"id": "conf-story", "title": "Storytelling Practice", "prompt": "Tell a short story about a challenge you overcame in your career."},
        {"id": "conf-opinion", "title": "Expressing Opinions Clearly", "prompt": "Share your opinion on remote work vs office collaboration with clear reasons."},
        {"id": "conf-debate", "title": "Friendly Debate", "prompt": "Defend TypeScript over plain JavaScript in a large team codebase."},
    ],
    "free": [
        {"id": "free-open", "title": "Open Free Conversation", "prompt": "Talk naturally about anything on your mind—tech, career, life, or hobbies."},
    ],
}

SEED_VOCABULARY = [
    {
        "word": "Collaborate",
        "category": "professional",
        "hindi_meaning": "मिलकर काम करना",
        "english_definition": "To work jointly with others on an activity or project.",
        "example_sentence": "I collaborate with backend developers to integrate APIs.",
        "synonyms": ["cooperate", "partner", "team up"],
        "antonyms": ["compete", "isolate"],
    },
    {
        "word": "Bottleneck",
        "category": "developer",
        "hindi_meaning": "रुकावट / गति धीमी करने वाला हिस्सा",
        "english_definition": "A point of congestion in a system that slows down overall performance.",
        "example_sentence": "Database indexing removed the main performance bottleneck.",
        "synonyms": ["constraint", "blocker", "jam"],
        "antonyms": ["accelerator", "catalyst"],
    },
    {
        "word": "Clarify",
        "category": "professional",
        "hindi_meaning": "स्पष्ट करना",
        "english_definition": "To make a statement or situation less confused and easier to understand.",
        "example_sentence": "Could you clarify the acceptance criteria for this ticket?",
        "synonyms": ["explain", "illuminate", "specify"],
        "antonyms": ["confuse", "obscure"],
    },
    {
        "word": "Trade-off",
        "category": "developer",
        "hindi_meaning": "दो विकल्पों के बीच संतुलन / समझौता",
        "english_definition": "A balance achieved between two desirable but incompatible features.",
        "example_sentence": "There is a trade-off between model size and response latency.",
        "synonyms": ["compromise", "balance"],
        "antonyms": ["win-win"],
    },
    {
        "word": "Follow up",
        "category": "phrasal_verb",
        "hindi_meaning": "आगे की जानकारी लेना / दोबारा संपर्क करना",
        "english_definition": "To check on the progress of something or contact someone again after an earlier interaction.",
        "example_sentence": "I will follow up with the client after deploying the hotfix.",
        "synonyms": ["check in", "revisit"],
        "antonyms": ["ignore", "drop"],
    },
    {
        "word": "Break the ice",
        "category": "idiom",
        "hindi_meaning": "झिझक दूर करना / बातचीत शुरू करना",
        "english_definition": "To do or say something to relieve tension and start a friendly conversation.",
        "example_sentence": "A quick informal chat helped break the ice in our first client call.",
        "synonyms": ["warm up", "initiate"],
        "antonyms": ["freeze", "alienate"],
    },
    {
        "word": "Proactive",
        "category": "professional",
        "hindi_meaning": "पहले से सक्रिय / पहल करने वाला",
        "english_definition": "Creating or controlling a situation rather than just responding to it after it happens.",
        "example_sentence": "Being proactive about edge cases saved us during the release.",
        "synonyms": ["forward-looking", "enterprising"],
        "antonyms": ["reactive", "passive"],
    },
    {
        "word": "Articulate",
        "category": "professional",
        "hindi_meaning": "स्पष्ट रूप से व्यक्त करना",
        "english_definition": "Able to express ideas fluently and coherently.",
        "example_sentence": "Practice helps you articulate complex system designs calmly.",
        "synonyms": ["eloquent", "expressive", "clear"],
        "antonyms": ["inarticulate", "hesitant"],
    },
]


def seed_initial_data(db: Session) -> None:
    """Ensure default profile, settings, vocabulary, and 90-day roadmap exist."""
    if not db.query(UserProfile).first():
        db.add(UserProfile(id=1))

    if not db.query(AppSettingsModel).first():
        db.add(AppSettingsModel(id=1))

    if db.query(VocabularyItem).count() == 0:
        for item in SEED_VOCABULARY:
            db.add(VocabularyItem(**item))

    if db.query(LearningRoadmapItem).count() == 0:
        phases = [
            (1, 30, "Foundation & Hesitation Removal", "fluency", "Build daily speaking habit, remove fear of mistakes, master core tenses and V/W/TH clarity."),
            (31, 60, "Professional & Developer Fluency", "developer", "Master standups, code reviews, system design explanations, and polite client communication."),
            (61, 90, "Interview & Executive Confidence", "interview", "Practice STAR stories, mock international interviews, salary negotiation, and impromptu speaking."),
        ]
        for start_d, end_d, phase_name, focus, desc in phases:
            for d in range(start_d, end_d + 1):
                db.add(
                    LearningRoadmapItem(
                        day_number=d,
                        phase=phase_name,
                        title=f"Day {d}: {phase_name.split('&')[0].strip()} Drill",
                        focus_area=focus,
                        description=desc,
                    )
                )

    today = date.today()
    if not db.query(DailyActivity).filter(DailyActivity.activity_date == today).first():
        db.add(DailyActivity(activity_date=today))

    db.commit()


def update_spaced_repetition(item: VocabularyItem, quality: int) -> VocabularyItem:
    """SM-2 spaced repetition update (quality 0..5)."""
    q = max(0, min(5, quality))
    if q < 3:
        item.interval_days = 1
        item.status = "learning"
    else:
        if item.review_count == 0:
            item.interval_days = 1
        elif item.review_count == 1:
            item.interval_days = 6
        else:
            item.interval_days = max(1, int(round(item.interval_days * item.ease_factor)))
        item.status = "learned" if item.interval_days >= 6 else "learning"

    item.ease_factor = max(
        1.3, item.ease_factor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))
    )
    item.review_count += 1
    item.next_review_at = datetime.utcnow() + timedelta(days=item.interval_days)
    return item


def get_daily_plan_schedule(activity: DailyActivity | None) -> list[dict[str, Any]]:
    return [
        {
            "id": "warmup",
            "title": "Warm-up Conversation",
            "minutes": 5,
            "mode": "daily",
            "completed": bool(activity.warmup_done) if activity else False,
            "description": "Start speaking freely without worrying about perfection.",
        },
        {
            "id": "pronunciation",
            "title": "Pronunciation Drill",
            "minutes": 5,
            "mode": "pronunciation",
            "completed": bool(activity.pronunciation_done) if activity else False,
            "description": "Practice V/W, TH, S/SH, and developer word stress.",
        },
        {
            "id": "vocab_grammar",
            "title": "Vocabulary & Grammar",
            "minutes": 5,
            "mode": "vocabulary",
            "completed": bool(activity.vocab_grammar_done) if activity else False,
            "description": "Review spaced-repetition words and create your own sentences.",
        },
        {
            "id": "professional",
            "title": "Professional / Dev Conversation",
            "minutes": 10,
            "mode": "developer",
            "completed": bool(activity.professional_done) if activity else False,
            "description": "Simulate standups, client calls, or technical interviews.",
        },
        {
            "id": "revision",
            "title": "Feedback & Revision",
            "minutes": 5,
            "mode": "mistakes",
            "completed": bool(activity.revision_done) if activity else False,
            "description": "Review today's corrections and repeat improved sentences.",
        },
    ]
