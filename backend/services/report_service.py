"""Real analytics aggregation and CSV/PDF progress report generation."""

from __future__ import annotations

import csv
import io
from datetime import date, timedelta
from typing import Any

from sqlalchemy import desc
from sqlalchemy.orm import Session

from backend.database.models import (
    ConversationSession,
    DailyActivity,
    MistakeRecord,
    PronunciationAttempt,
    UserProfile,
    VocabularyItem,
)


def compute_streak(db: Session) -> int:
    activities = (
        db.query(DailyActivity)
        .filter(DailyActivity.speaking_seconds > 0)
        .order_by(desc(DailyActivity.activity_date))
        .all()
    )
    if not activities:
        return 0
    dates = {a.activity_date for a in activities}
    streak = 0
    cursor = date.today()
    if cursor not in dates:
        cursor = cursor - timedelta(days=1)
    while cursor in dates:
        streak += 1
        cursor = cursor - timedelta(days=1)
    return streak


def get_dashboard_analytics(db: Session, period: str = "weekly") -> dict[str, Any]:
    """Compute dashboard metrics exclusively from real stored SQLite data."""
    days_map = {"daily": 1, "weekly": 7, "monthly": 30}
    lookback = days_map.get(period, 7)
    since_date = date.today() - timedelta(days=lookback - 1)

    profile = db.query(UserProfile).first()
    activities = (
        db.query(DailyActivity)
        .filter(DailyActivity.activity_date >= since_date)
        .order_by(DailyActivity.activity_date)
        .all()
    )
    all_sessions = db.query(ConversationSession).order_by(desc(ConversationSession.started_at)).all()
    recent_sessions = all_sessions[:5]
    mistakes = (
        db.query(MistakeRecord)
        .order_by(desc(MistakeRecord.occurrences), desc(MistakeRecord.last_seen_at))
        .limit(6)
        .all()
    )
    vocab_total = db.query(VocabularyItem).count()
    vocab_learned = db.query(VocabularyItem).filter(VocabularyItem.status == "learned").count()
    pronunciation_count = db.query(PronunciationAttempt).count()

    total_speaking_sec = sum(a.speaking_seconds for a in db.query(DailyActivity).all())
    period_speaking_sec = sum(a.speaking_seconds for a in activities)
    today_act = db.query(DailyActivity).filter(DailyActivity.activity_date == date.today()).first()

    total_words = sum(a.words_spoken for a in activities)
    total_fillers = sum(a.filler_words for a in activities)
    total_checks = sum(a.grammar_checks for a in activities)
    total_clean = sum(a.grammar_clean for a in activities)

    grammar_accuracy = round((total_clean / total_checks) * 100, 1) if total_checks > 0 else None
    avg_wpm = (
        round(sum(s.avg_wpm for s in all_sessions if s.avg_wpm > 0) / max(1, len([s for s in all_sessions if s.avg_wpm > 0])), 1)
        if any(s.avg_wpm > 0 for s in all_sessions)
        else None
    )

    chart_series = [
        {
            "date": a.activity_date.isoformat(),
            "speaking_minutes": round(a.speaking_seconds / 60, 1),
            "words_spoken": a.words_spoken,
            "filler_words": a.filler_words,
            "grammar_accuracy": round((a.grammar_clean / a.grammar_checks) * 100, 1) if a.grammar_checks > 0 else None,
        }
        for a in activities
    ]

    return {
        "period": period,
        "profile": {
            "name": profile.name if profile else "Developer",
            "estimated_cefr": profile.estimated_cefr if profile else "B1",
            "cefr_note": profile.cefr_note if profile else "Informal estimate",
            "daily_goal_minutes": profile.daily_goal_minutes if profile else 30,
        },
        "summary": {
            "total_speaking_minutes": round(total_speaking_sec / 60, 1),
            "period_speaking_minutes": round(period_speaking_sec / 60, 1),
            "today_speaking_minutes": round((today_act.speaking_seconds if today_act else 0) / 60, 1),
            "streak_days": compute_streak(db),
            "vocab_learned": vocab_learned,
            "vocab_total": vocab_total,
            "grammar_accuracy_pct": grammar_accuracy,
            "avg_wpm": avg_wpm,
            "total_fillers": total_fillers,
            "total_words": total_words,
            "sessions_count": len(all_sessions),
            "pronunciation_attempts": pronunciation_count,
        },
        "chart_series": chart_series,
        "recent_conversations": [
            {
                "id": s.id,
                "mode": s.mode,
                "topic": s.topic,
                "duration_seconds": s.duration_seconds,
                "user_words_count": s.user_words_count,
                "avg_wpm": s.avg_wpm,
                "started_at": s.started_at.isoformat(),
            }
            for s in recent_sessions
        ],
        "common_mistakes": [
            {
                "id": m.id,
                "category": m.category,
                "original": m.original_sentence,
                "corrected": m.corrected_sentence,
                "occurrences": m.occurrences,
            }
            for m in mistakes
        ],
    }


def export_report_csv(db: Session, period: str = "monthly") -> str:
    data = get_dashboard_analytics(db, period)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["Date", "Speaking Minutes", "Words Spoken", "Filler Words", "Grammar Accuracy (%)"])
    for row in data["chart_series"]:
        writer.writerow([
            row["date"],
            row["speaking_minutes"],
            row["words_spoken"],
            row["filler_words"],
            row["grammar_accuracy"] if row["grammar_accuracy"] is not None else "",
        ])
    return buf.getvalue()


def export_report_pdf(db: Session, period: str = "monthly") -> bytes:
    """Generate a clean, valid single-page PDF progress report without external native libs."""
    data = get_dashboard_analytics(db, period)
    s = data["summary"]
    lines = [
        f"FlexSpeak AI - Progress Report ({period.upper()})",
        f"Learner: {data['profile']['name']} | Informal CEFR Estimate: {data['profile']['estimated_cefr']}",
        f"Total Speaking Time: {s['total_speaking_minutes']} min | Streak: {s['streak_days']} days",
        f"Sessions Completed: {s['sessions_count']} | Words Spoken: {s['total_words']}",
        f"Vocabulary Learned: {s['vocab_learned']} / {s['vocab_total']}",
        f"Grammar Accuracy: {s['grammar_accuracy_pct'] if s['grammar_accuracy_pct'] is not None else 'N/A'}%",
        f"Average WPM: {s['avg_wpm'] if s['avg_wpm'] is not None else 'N/A'} | Fillers: {s['total_fillers']}",
        "",
        "Recent Common Mistakes:",
    ]
    for m in data["common_mistakes"][:5]:
        lines.append(f"- [{m['category']}] {m['original']} -> {m['corrected']} ({m['occurrences']}x)")
    if not data["common_mistakes"]:
        lines.append("- No recorded mistakes yet.")

    def _pdf_escape(text: str) -> str:
        return text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")

    content_ops = ["BT", "/F1 12 Tf", "50 750 Td", "16 TL"]
    for idx, line in enumerate(lines):
        safe = _pdf_escape(line[:95])
        if idx == 0:
            content_ops.append(f"({safe}) Tj")
        else:
            content_ops.append(f"T* ({safe}) Tj")
    content_ops.append("ET")
    stream_bytes = "\n".join(content_ops).encode("latin-1", errors="replace")

    objects = [
        b"1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
        b"2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n",
        b"3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n",
        f"4 0 obj << /Length {len(stream_bytes)} >> stream\n".encode("ascii") + stream_bytes + b"\nendstream endobj\n",
        b"5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n",
    ]

    pdf = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for obj in objects:
        offsets.append(len(pdf))
        pdf.extend(obj)
    xref_pos = len(pdf)
    pdf.extend(f"xref\n0 {len(offsets)}\n0000000000 65535 f \n".encode("ascii"))
    for off in offsets[1:]:
        pdf.extend(f"{off:010d} 00000 n \n".encode("ascii"))
    pdf.extend(
        f"trailer << /Size {len(offsets)} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("ascii")
    )
    return bytes(pdf)
