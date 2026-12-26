"""Local Resume & Job Description parser and personalized interview question generator."""

from __future__ import annotations

import io
import json
import re
from typing import Any

from pypdf import PdfReader

from backend.ai.ollama_client import ollama_client

KNOWN_TECH_SKILLS = [
    "React", "Next.js", "TypeScript", "JavaScript", "Node.js", "Python", "FastAPI",
    "Django", "PostgreSQL", "SQLite", "MongoDB", "Redis", "Docker", "Kubernetes",
    "AWS", "CI/CD", "GraphQL", "REST", "WebSockets", "Tailwind", "Git", "Linux",
]


def extract_text_from_pdf_bytes(pdf_bytes: bytes) -> str:
    reader = PdfReader(io.BytesIO(pdf_bytes))
    pages = [page.extract_text() or "" for page in reader.pages]
    return "\n".join(pages).strip()


def extract_skills(resume_text: str, job_description: str) -> list[str]:
    combined = f"{resume_text}\n{job_description}".lower()
    found = [skill for skill in KNOWN_TECH_SKILLS if re.search(rf"\b{re.escape(skill.lower())}\b", combined)]
    return found or ["Software Engineering", "System Design", "Problem Solving"]


async def generate_interview_questions(
    role_title: str,
    resume_text: str,
    job_description: str,
    model: str | None = None,
) -> dict[str, Any]:
    skills = extract_skills(resume_text, job_description)
    fallback_questions = [
        {"category": "HR", "question": f"Tell me about yourself and why you are interested in this {role_title} role."},
        {"category": "Technical", "question": f"Walk me through a project where you used {skills[0]} and solved a tough technical challenge."},
        {"category": "Behavioral (STAR)", "question": "Tell me about a time you disagreed with a teammate or received critical code review feedback."},
        {"category": "System Design", "question": "How would you design a scalable real-time notification or voice feature for thousands of users?"},
        {"category": "Closing", "question": "What are your salary expectations and what questions do you have for us?"},
    ]

    if not resume_text.strip() and not job_description.strip():
        return {"skills": skills, "questions": fallback_questions, "source": "curated"}

    prompt = f"""Generate 6 tailored interview questions for a {role_title} candidate.
Extracted skills: {', '.join(skills)}.
Resume excerpt: {resume_text[:1800]}
Job Description excerpt: {job_description[:1800]}

Return ONLY a JSON array of objects with keys: "category" (HR | Technical | Behavioral (STAR) | System Design) and "question" (string)."""

    try:
        raw, _ = await ollama_client.chat(
            messages=[
                {"role": "system", "content": "You are an international tech recruiter and engineering manager. Output only valid JSON."},
                {"role": "user", "content": prompt},
            ],
            model=model,
            temperature=0.4,
            format_json=True,
        )
        parsed = json.loads(raw)
        if isinstance(parsed, dict) and "questions" in parsed:
            parsed = parsed["questions"]
        if isinstance(parsed, list) and len(parsed) >= 3:
            cleaned = [
                {
                    "category": str(item.get("category", "Interview")),
                    "question": str(item.get("question", "")),
                }
                for item in parsed
                if isinstance(item, dict) and item.get("question")
            ]
            if cleaned:
                return {"skills": skills, "questions": cleaned, "source": "ollama"}
    except Exception:
        pass

    return {"skills": skills, "questions": fallback_questions, "source": "fallback"}
