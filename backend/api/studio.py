"""Private Interview Studio documents in the authenticated account database."""

import asyncio
import io
import json
import zipfile
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Response, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import JSON, Column, Integer, LargeBinary, String
from sqlalchemy.orm import defer

from backend.database.account_data import account_id
from backend.database.db import Base, SessionLocal, get_db
from backend.database.models import AIInterviewSession
from backend.services import studio as engine
from backend.services.ai_interview_service import (
    CandidateContext,
    generate_interview_plan,
)


class Resume(Base):
    __tablename__ = "studio_resume_versions"
    __table_args__ = {"sqlite_autoincrement": True}
    id = Column(Integer, primary_key=True)
    name = Column(String, nullable=False)
    raw = Column(LargeBinary, nullable=False)
    parent = Column(Integer)
    data = Column(JSON, default=dict)
    history = Column(JSON, default=list)


def authenticated():
    if account_id.get() is None:
        raise HTTPException(401, "Sign in to use Interview Studio")


router = APIRouter(prefix="/api/v1", dependencies=[Depends(authenticated)])


def find(db, id):
    obj = db.get(Resume, id)
    if not obj:
        raise HTTPException(404, "Resume unavailable")
    return obj


def summary(r):
    return dict(
        id=r.id,
        name=r.name,
        parent=r.parent,
        role=r.data.get("job", {}).get("role"),
        match_score=r.data.get("match", {}).get("score"),
        confirmed=r.data.get("confirmed", False),
        step=r.data.get("step", 0),
        score=r.data.get("ats", {}).get("score"),
    )


@router.post("/resumes/upload")
async def upload(file: UploadFile, db=Depends(get_db)):
    raw = await file.read(10485761)
    if len(raw) > 10485760:
        raise HTTPException(413, "Maximum file size is 10 MB")
    name = Path(file.filename or "").name[:200]
    ext = Path(name).suffix.lower()
    valid = ext == ".pdf" and raw.startswith(b"%PDF-") and b"%%EOF" in raw[-2048:]
    if ext == ".docx" and raw.startswith(b"PK"):
        try:
            with zipfile.ZipFile(io.BytesIO(raw)) as z:
                valid = (
                    "word/document.xml" in z.namelist()
                    and "[Content_Types].xml" in z.namelist()
                    and len(z.filelist) < 1000
                    and sum(i.file_size for i in z.filelist) < 40000000
                    and not any(
                        "vbaproject" in n.lower() or "/embeddings/" in n.lower()
                        for n in z.namelist()
                    )
                )
        except zipfile.BadZipFile:
            valid = False
    if not valid:
        raise HTTPException(422, "Choose a valid, non-empty PDF or macro-free DOCX")
    r = Resume(name=name, raw=raw)
    db.add(r)
    db.commit()
    return summary(r)


@router.get("/resumes/templates")
def list_templates():
    return engine.RESUME_TEMPLATES


class CreateResumeAIRequest(BaseModel):
    full_name: str = Field(min_length=1, max_length=120)
    target_role: str = Field(min_length=1, max_length=160)
    email: str = Field("", max_length=160)
    phone: str = Field("", max_length=64)
    location: str = Field("", max_length=120)
    linkedin: str = Field("", max_length=200)
    github: str = Field("", max_length=200)
    years_experience: float | None = Field(None, ge=0, le=60)
    skills: str = Field("", max_length=2000)
    experience_notes: str = Field("", max_length=6000)
    education: str = Field("", max_length=1500)
    projects: str = Field("", max_length=4000)
    summary_notes: str = Field("", max_length=1500)
    template: str = Field("modern_pro", max_length=64)


def _deterministic_resume_text(body: CreateResumeAIRequest) -> str:
    contact_parts = [p.strip() for p in [body.location, body.phone, body.email] if p.strip()]
    link_parts = [p.strip() for p in [body.linkedin, body.github] if p.strip()]
    lines = [body.full_name.strip().upper(), body.target_role.strip()]
    if contact_parts:
        lines.append(" | ".join(contact_parts))
    if link_parts:
        lines.append(" | ".join(link_parts))
    lines.append("")
    lines.append("PROFESSIONAL SUMMARY")
    if body.summary_notes.strip():
        lines.append(body.summary_notes.strip())
    else:
        exp_phrase = (
            f" with {body.years_experience:g} years of experience"
            if body.years_experience
            else ""
        )
        skill_phrase = f" specializing in {body.skills.strip()}" if body.skills.strip() else ""
        lines.append(f"{body.target_role.strip()}{exp_phrase}{skill_phrase}.")
    if body.skills.strip():
        lines.extend(["", "TECHNICAL SKILLS", body.skills.strip()])
    if body.experience_notes.strip():
        lines.extend(["", "PROFESSIONAL EXPERIENCE"])
        for row in body.experience_notes.splitlines():
            if row.strip():
                lines.append(row.strip())
    if body.projects.strip():
        lines.extend(["", "PROJECTS"])
        for row in body.projects.splitlines():
            if row.strip():
                lines.append(row.strip())
    if body.education.strip():
        lines.extend(["", "EDUCATION"])
        for row in body.education.splitlines():
            if row.strip():
                lines.append(row.strip())
    return "\n".join(lines).strip()


@router.post("/resumes/create-with-ai")
async def create_resume_with_ai(body: CreateResumeAIRequest, db=Depends(get_db)):
    """Create a complete ATS-friendly resume from scratch using local AI (with safe deterministic fallback)."""
    resume_text = _deterministic_resume_text(body)
    ai_used = False
    try:
        sys_prompt = (
            "Create a clean, plain-text, single-column ATS-friendly resume using ONLY the facts provided by the user. "
            "Use standard uppercase headings: PROFESSIONAL SUMMARY, TECHNICAL SKILLS, PROFESSIONAL EXPERIENCE, PROJECTS, EDUCATION (omit empty sections). "
            "STRICT RULE: NEVER invent companies, degrees, dates, certifications, metrics, percentages, or skills not supplied by the user. "
            "Output ONLY the resume text with no markdown code fences or commentary."
        )
        raw, _ = await asyncio.wait_for(
            engine.ollama_client.chat(
                messages=[
                    {"role": "system", "content": sys_prompt},
                    {"role": "user", "content": json.dumps(body.model_dump())},
                ],
                temperature=0.3,
            ),
            timeout=30.0,
        )
        cleaned = raw.replace("```", "").strip()
        if len(cleaned) >= 60 and body.full_name.split()[0].lower() in cleaned.lower():
            resume_text = cleaned
            ai_used = True
    except Exception:
        ai_used = False

    safe_stem = "".join(
        c if c.isalnum() or c in "_-" else "_"
        for c in f"{body.full_name.strip()}_{body.target_role.strip()}_AI_Resume"
    ).strip("_")[:120] or "AI_Resume"
    filename = f"{safe_stem}.docx"
    raw_bytes = engine.export(resume_text, "docx")

    parsed = engine.parse(resume_text)
    skill_data = engine.skills(resume_text)
    profile = {**parsed, **skill_data}
    if not profile.get("full_name"):
        profile["full_name"] = body.full_name.strip()
    if body.email and not profile.get("email"):
        profile["email"] = body.email.strip()
    if body.phone and not profile.get("phone"):
        profile["phone"] = body.phone.strip()
    if body.location and not profile.get("location"):
        profile["location"] = body.location.strip()

    doc_data = {
        "text": resume_text,
        "draft_text": resume_text,
        "profile": profile,
        "selected_template": body.template or "modern_pro",
        "job": {"role": body.target_role.strip(), "description": "", "level": "", "industry": "", "required": ""},
        "warnings": [],
        "issues": [],
        "created_from_scratch": True,
        "ai_generated": ai_used,
    }
    r = Resume(
        name=filename,
        raw=raw_bytes,
        data=doc_data,
        history=[
            {
                "stage": "Created from scratch with AI" if ai_used else "Created from scratch",
                "time": datetime.now(timezone.utc).isoformat(),
            }
        ],
    )
    db.add(r)
    db.commit()
    return {**summary(r), "ai_generated": ai_used}


@router.get("/resumes")
def versions(db=Depends(get_db)):
    return [
        summary(r)
        for r in db.query(Resume)
        .options(defer(Resume.raw))
        .order_by(Resume.id.desc())
        .yield_per(1)
    ]


@router.get("/resumes/{id}/file")
def original_file(id: int, db=Depends(get_db)):
    r = find(db, id)
    ext = Path(r.name).suffix.lower()
    media = (
        "application/pdf"
        if ext == ".pdf"
        else "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    )
    return Response(
        r.raw,
        media_type=media,
        headers={"Content-Disposition": f'inline; filename="{Path(r.name).name}"'},
    )


class DraftSave(BaseModel):
    draft_text: str = Field("", max_length=80000)
    selected_template: str = Field("clean_ats", max_length=64)
    suggestion_decisions: dict[str, str] = Field(default_factory=dict)


@router.patch("/resumes/{id}/draft")
def save_draft(id: int, body: DraftSave, db=Depends(get_db)):
    r = find(db, id)
    d = dict(r.data or {})
    d["draft_text"] = body.draft_text
    d["selected_template"] = body.selected_template
    d["suggestion_decisions"] = body.suggestion_decisions
    d["draft_updated_at"] = datetime.now(timezone.utc).isoformat()
    r.data = d
    db.commit()
    return {"id": r.id, "saved": True, "selected_template": body.selected_template}


class AssistantRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    draft_text: str = Field("", max_length=80000)
    target_role: str = Field("", max_length=160)
    action: str = Field("chat", max_length=64)


@router.post("/resumes/{id}/assistant")
async def resume_assistant(id: int, body: AssistantRequest, db=Depends(get_db)):
    """Local LLM chat assistant for tailoring, rewriting summaries, and polishing resume text."""
    r = find(db, id)
    d = _ensure_extracted(r, db)
    resume_text = (body.draft_text or d.get("draft_text") or d.get("text") or "")[:7000]
    role = body.target_role.strip() or (d.get("job") or {}).get("role") or "Software Developer"
    system_prompt = (
        "You are an honest, concise AI Resume Assistant inside SpeakPro AI. "
        "Help the candidate improve their resume wording, summary, bullet clarity, and ATS keywords. "
        "STRICT RULE: NEVER invent companies, degrees, dates, metrics, percentages, or skills not present in the resume "
        "or explicitly stated by the user. If a metric is missing, ask them for the real figure or use a clean placeholder like '[X%]'. "
        "Return a valid JSON object with keys: "
        "reply (string, concise helpful guidance), "
        "original_snippet (string or null, exact short line from resume if suggesting a direct edit), "
        "suggested_text (string or null, improved replacement text using only truthful facts)."
    )
    user_payload = json.dumps(
        {
            "action": body.action,
            "target_role": role,
            "user_request": body.message,
            "resume_text": resume_text,
        }
    )
    try:
        raw, _ = await asyncio.wait_for(
            engine.ollama_client.chat(
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_payload},
                ],
                temperature=0.35,
            ),
            timeout=35.0,
        )
        parsed: dict = {}
        try:
            start = raw.find("{")
            end = raw.rfind("}")
            if start != -1 and end != -1 and end > start:
                parsed = json.loads(raw[start : end + 1])
        except Exception:
            parsed = {}
        return {
            "reply": str(parsed.get("reply") or raw.strip() or "Here is a suggested improvement based on your resume."),
            "original_snippet": parsed.get("original_snippet"),
            "suggested_text": parsed.get("suggested_text"),
            "action": body.action,
        }
    except Exception:
        return {
            "reply": (
                "Local AI (Ollama) is currently unavailable or timed out. "
                "You can still edit your resume directly, switch templates, and export a clean ATS-friendly PDF. "
                "Retry once Ollama is running."
            ),
            "original_snippet": None,
            "suggested_text": None,
            "action": body.action,
        }


class StyledExportRequest(BaseModel):
    template: str = "clean_ats"
    text: str | None = Field(None, max_length=80000)
    font_family: str = "Helvetica"
    font_size: float = Field(10.0, ge=8.5, le=12.5)
    line_spacing: float = Field(1.3, ge=1.15, le=1.6)
    margin_pt: float = Field(48.0, ge=32.0, le=72.0)
    accent_color: str = "#6d28d9"
    filename: str = Field("Resume.pdf", max_length=160)


@router.post("/resumes/{id}/export-styled")
def export_styled(id: int, body: StyledExportRequest, db=Depends(get_db)):
    r = find(db, id)
    d = _ensure_extracted(r, db)
    source_text = (body.text or d.get("draft_text") or d.get("text") or "").strip()
    if not source_text:
        raise HTTPException(422, "Resume text is empty")
    pdf_bytes, validation = engine.export_styled_pdf(
        text=source_text,
        template=body.template,
        font_family=body.font_family,
        font_size=body.font_size,
        line_spacing=body.line_spacing,
        margin_pt=body.margin_pt,
        accent_color=body.accent_color,
    )
    safe_name = Path(body.filename or "Resume.pdf").name
    if not safe_name.lower().endswith(".pdf"):
        safe_name = safe_name + ".pdf"
    safe_name = "".join(c for c in safe_name if c.isalnum() or c in "._- ")[:120] or "Resume.pdf"
    return Response(
        pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{safe_name}"',
            "X-PDF-Selectable": str(validation.get("selectable_text", False)).lower(),
            "X-PDF-Pages": str(validation.get("page_count", 0)),
        },
    )


@router.get("/resumes/{id}")
def read(id: int, db=Depends(get_db)):
    r = find(db, id)
    extra = {}
    if "profile" in r.data:
        extra["claims"] = engine.claims(
            r.data["text"], r.data["profile"], r.data.get("confirmed", False)
        )
        extra["quality"] = engine.quality(
            r.data["profile"], r.data.get("job", {}).get("role")
        )
    return {**summary(r), **r.data, **extra, "history": r.history}


@router.delete("/resumes/{id}")
def remove(id: int, db=Depends(get_db)):
    r = find(db, id)
    from backend.orchestration.orchestrator import ai_orchestrator

    for session in db.query(AIInterviewSession):
        if (session.extracted_resume or {}).get("source_id") == id:
            ai_orchestrator.pop_prepared_intro(session.id)
            session.extracted_resume = {}
            session.resume_text = ""
            session.resume_filename = None
            session.primary_skills = []
            session.secondary_skills = []
            session.interview_plan = generate_interview_plan(
                target_role=session.target_role,
                interview_type=session.interview_type,
                difficulty=session.difficulty,
                duration_minutes=session.duration_minutes,
                primary_skills=[],
                extracted_resume={},
            )
    db.delete(r)
    db.commit()
    return {"deleted": id}


@router.get("/interviews/analytics")
def analytics(db=Depends(get_db)):
    rows = (
        db.query(AIInterviewSession)
        .filter_by(status="completed")
        .order_by(AIInterviewSession.completed_at)
        .all()
    )
    return [
        dict(
            id=s.id,
            role=s.target_role,
            type=s.interview_type,
            level=s.difficulty,
            score=s.overall_score,
            seconds=s.elapsed_seconds,
            date=s.completed_at or s.created_at,
            completed=s.core_questions_asked,
            resume=(s.extracted_resume or {}).get("source_id"),
            competencies=[
                k
                for k, v in (s.report or {}).get("rubric", {}).items()
                if v is not None
            ],
            rubric=(s.report or {}).get("rubric", {}),
            weak=(s.report or {}).get("weak_areas", []),
            strong=(s.report or {}).get("strengths", []),
            practice=(s.report or {}).get("recommended_improvements", []),
            missed=[
                c
                for t in (s.report or {}).get("questions", [])
                for c in t.get("missing_concepts", []) or []
            ],
        )
        for s in rows
    ]


class Job(BaseModel):
    role: str = Field("", max_length=160)
    description: str = Field("", max_length=20000)
    level: str = Field("", max_length=100)
    industry: str = Field("", max_length=120)
    required: str = Field("", max_length=1500)
    weights: dict[str, int] = Field(default_factory=dict)


class Revision(BaseModel):
    text: str = Field(min_length=1, max_length=80000)


class Profile(BaseModel):
    model_config = ConfigDict(extra="forbid")
    headline: str = ""
    responsibilities: list[str] = []
    full_name: str = ""
    email: str = ""
    phone: str = ""
    location: str = ""
    linkedin: str = ""
    github: str = ""
    portfolio: str = ""
    years_experience: float | None = Field(None, ge=0, le=100)
    overlapping_dates: bool = False
    summary: list[str] = []
    technical_skills: list[str] = []
    soft_skills: list[str] = []
    employment: list[str] = []
    companies: list[str] = []
    job_titles: list[str] = []
    employment_dates: list[str] = []
    projects: list[str] = []
    education: list[str] = []
    certifications: list[str] = []
    achievements: list[str] = []
    languages: list[str] = []


def checked(text, fmt):
    try:
        return engine.verified_export(text, fmt)
    except Exception as exc:
        raise HTTPException(
            422, "Text verification failed. Try DOCX or check unsupported characters."
        ) from exc


@router.post("/resumes/{id}/versions")
def save_version(id: int, body: Revision, db=Depends(get_db)):
    old = find(db, id)
    if not body.text.strip():
        raise HTTPException(422, "Resume cannot be blank")
    r = Resume(
        name=Path(old.name).stem + "-edited.docx",
        raw=checked(body.text, "docx"),
        parent=id,
    )
    db.add(r)
    db.commit()
    return summary(r)


@router.patch("/resumes/{id}")
def confirm(id: int, body: Profile, db=Depends(get_db)):
    r = find(db, id)
    if "ats" not in r.data:
        raise HTTPException(409, "Finish extraction first")
    r.data = {**r.data, "profile": body.model_dump(), "confirmed": True}
    if r.data.get("match"):
        r.data = {
            **r.data,
            "match": engine.match(
                engine.reviewed_text(body.model_dump()),
                body.model_dump(),
                r.data["job"],
                r.data["match"].get("evidence"),
            ),
        }
    r.data = {**r.data, "plan": blueprint(r.data)}
    db.commit()
    return read(id, db)


@router.post("/resumes/{id}/export")
def download(id: int, format: str = "pdf", db=Depends(get_db)):
    r = find(db, id)
    if format == "original":
        return Response(
            r.raw,
            media_type="application/octet-stream",
            headers={"Content-Disposition": "attachment"},
        )
    if format not in ("docx", "pdf") or not r.data.get("text"):
        raise HTTPException(422, "Select a parsed version and PDF or DOCX")
    return Response(
        checked(r.data["text"], format),
        media_type="application/pdf"
        if format == "pdf"
        else "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f"attachment; filename=resume.{format}"},
    )


def validate(job):
    if any(
        k not in engine.WEIGHTS or not 0 <= v <= 100 for k, v in job.weights.items()
    ):
        raise HTTPException(422, "Invalid job weights")
    return job.model_dump()


STAGES = [
    "Extracting resume information",
    "Analyzing professional experience",
    "Detecting technical skills",
    "Checking ATS compatibility",
    "Matching job requirements",
    "Generating improvement suggestions",
    "Preparing personalized interview plan",
    "Analysis completed",
]


def blueprint(d):
    return generate_interview_plan(
        target_role=d.get("job", {}).get("role") or "your selected role",
        interview_type="practice",
        difficulty=d.get("job", {}).get("level") or "selected",
        duration_minutes=30,
        primary_skills=d["profile"]["technical_skills"],
        extracted_resume=d["profile"],
    )


def event(**args):
    return "data: " + json.dumps(args) + "\n\n"


@router.post("/resumes/{id}/analyze")
async def analyze(id: int, job: Job = Job(), db=Depends(get_db)):
    find(db, id)
    target = validate(job)

    async def stream():
        with SessionLocal() as work:
            r = find(work, id)
            d = dict(r.data)
            start = d.get("step", 0) if d.get("rules") == 2 else 0
            if target != d.get("job"):
                start = min(4, start)
            if start == 8 and not d.get("ai_available"):
                start = 5
            d.update(job=target, rules=2)
            for step in range(start, 8):
                if step == 4 and not (job.description.strip() or job.required.strip()):
                    d.pop("match", None)
                    continue
                if step == 5 and d.get("ai_available"):
                    continue
                yield event(stage=STAGES[step], step=step)
                try:
                    if step == 0:
                        d.update(await asyncio.to_thread(engine.extract, r.name, r.raw))
                    elif step == 1:
                        d["profile"] = engine.parse(d["text"])
                    elif step == 2:
                        d["profile"] = {**d["profile"], **engine.skills(d["text"])}
                    elif step == 3:
                        d["ats"] = engine.ats(d)
                    elif step == 4:
                        d["match"] = await engine.compare(d, target)
                    elif step == 5 and not d.get("ai_available"):
                        d.update(await engine.improve(d))
                    elif step == 6:
                        d["plan"] = blueprint(d)
                    d["step"] = step + 1
                    r.data = dict(d)
                    r.history = [
                        *r.history,
                        dict(
                            stage=STAGES[step],
                            time=datetime.now(timezone.utc).isoformat(),
                        ),
                    ]
                    work.commit()
                except Exception as exc:
                    work.rollback()
                    message = (
                        str(exc)
                        if isinstance(exc, ValueError) and step == 0
                        else "Check the document format and local model, then retry."
                    )
                    yield event(error=STAGES[step] + ". " + message)
                    return
            yield event(done=True, step=8, stage=STAGES[-1])

    return StreamingResponse(
        stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"},
    )


@router.get("/resumes/{id}/analysis")
def analysis(id: int, db=Depends(get_db)):
    return read(id, db)


@router.get("/resumes/{id}/ats-report")
@router.post("/resumes/{id}/ats-check")
def check(id: int, db=Depends(get_db)):
    r = find(db, id)
    if not r.data.get("text"):
        raise HTTPException(409, "Analyze your resume first")
    return r.data.get("ats") or engine.ats(r.data)


_JOBS_CACHE: dict[str, tuple[float, list[dict]]] = {}


def _strip_html(raw_html: str) -> str:
    import html as _html
    import re as _re

    text = _re.sub(r"<[^>]+>", " ", raw_html or "")
    text = _html.unescape(text)
    return _re.sub(r"\s+", " ", text).strip()


def _score_job_against_skills(job: dict, cv_skills: list[str], role_query: str) -> dict:
    import re as _re

    haystack = f"{job['title']} {' '.join(job.get('tags') or [])} {job.get('snippet', '')}".lower()
    norm_cv = [s.strip() for s in cv_skills if s and len(s.strip()) >= 2]
    matched: list[str] = []
    missing: list[str] = []

    for skill in norm_cv:
        token = skill.lower()
        pattern = r"(?<![a-z0-9])" + _re.escape(token) + r"(?![a-z0-9])"
        if _re.search(pattern, haystack):
            matched.append(skill)

    # Identify notable job tags not present in the CV
    cv_lower = {s.lower() for s in norm_cv}
    for tag in job.get("tags") or []:
        t = str(tag).strip()
        if t and len(t) >= 2 and t.lower() not in cv_lower and t.lower() not in haystack[:0]:
            if t not in missing:
                missing.append(t)

    score = 0
    if norm_cv:
        skill_ratio = min(1.0, len(matched) / min(len(norm_cv), 8))
        score += int(round(skill_ratio * 70))
    if role_query:
        q_words = [w for w in _re.findall(r"[a-z0-9]+", role_query.lower()) if len(w) > 2]
        if q_words:
            title_hits = sum(1 for w in q_words if w in job["title"].lower())
            score += int(round((title_hits / len(q_words)) * 30))
    elif matched:
        score += 15

    return {
        **job,
        "match_score": min(100, max(5 if (matched or role_query) else 0, score)),
        "matched_skills": matched[:8],
        "missing_skills": missing[:6],
    }


async def _fetch_live_jobs(query: str = "") -> tuple[list[dict], list[str]]:
    import time
    import httpx

    cache_key = (query or "").strip().lower()[:80]
    now = time.time()
    cached = _JOBS_CACHE.get(cache_key)
    if cached and (now - cached[0]) < 600:
        return cached[1], []

    jobs: list[dict] = []
    warnings: list[str] = []

    async with httpx.AsyncClient(timeout=12.0, follow_redirects=True) as client:
        # 1. Remotive (free public API, no key required)
        try:
            params = {"limit": 25}
            if query.strip():
                params["search"] = query.strip()[:80]
            resp = await client.get("https://remotive.com/api/remote-jobs", params=params)
            if resp.status_code == 200:
                for item in (resp.json().get("jobs") or [])[:25]:
                    url = str(item.get("url") or "")
                    if not url.startswith("http"):
                        continue
                    jobs.append(
                        {
                            "id": f"remotive-{item.get('id')}",
                            "source": "Remotive",
                            "title": str(item.get("title") or "").strip(),
                            "company": str(item.get("company_name") or "").strip(),
                            "location": str(item.get("candidate_required_location") or "Remote").strip(),
                            "salary": str(item.get("salary") or "").strip(),
                            "job_type": str(item.get("job_type") or "").replace("_", " ").title(),
                            "tags": list(item.get("tags") or [])[:10],
                            "url": url,
                            "published_at": str(item.get("publication_date") or "")[:10],
                            "snippet": _strip_html(str(item.get("description") or ""))[:260],
                        }
                    )
            else:
                warnings.append(f"Remotive returned HTTP {resp.status_code}")
        except Exception:
            warnings.append("Could not reach Remotive job feed.")

        # 2. Arbeitnow (free public API, no key required)
        try:
            resp = await client.get("https://www.arbeitnow.com/api/job-board-api")
            if resp.status_code == 200:
                q_low = query.strip().lower()
                for item in (resp.json().get("data") or [])[:40]:
                    title = str(item.get("title") or "").strip()
                    url = str(item.get("url") or "")
                    if not url.startswith("http"):
                        continue
                    tags = [str(t) for t in (item.get("tags") or [])[:10]]
                    if q_low and q_low not in title.lower() and not any(q_low in t.lower() for t in tags):
                        continue
                    jobs.append(
                        {
                            "id": f"arbeitnow-{item.get('slug')}",
                            "source": "Arbeitnow",
                            "title": title,
                            "company": str(item.get("company_name") or "").strip(),
                            "location": "Remote" if item.get("remote") else str(item.get("location") or "Europe"),
                            "salary": "",
                            "job_type": ", ".join(item.get("job_types") or []) or "Full-time",
                            "tags": tags,
                            "url": url,
                            "published_at": "",
                            "snippet": _strip_html(str(item.get("description") or ""))[:260],
                        }
                    )
            else:
                warnings.append(f"Arbeitnow returned HTTP {resp.status_code}")
        except Exception:
            warnings.append("Could not reach Arbeitnow job feed.")

    if jobs:
        _JOBS_CACHE[cache_key] = (now, jobs)
    return jobs, warnings


@router.get("/jobs/live")
async def live_jobs(query: str = "software developer"):
    jobs, warnings = await _fetch_live_jobs(query)
    return {
        "query": query,
        "skills_used": [],
        "jobs": [_score_job_against_skills(j, [], query) for j in jobs][:30],
        "warnings": warnings,
    }


@router.get("/resumes/{id}/live-jobs")
async def matched_live_jobs(id: int, query: str = "", db=Depends(get_db)):
    """Fetch real public jobs and score them locally against the selected CV (CV never leaves this machine)."""
    r = find(db, id)
    d = _ensure_extracted(r, db)
    profile = d.get("profile") or {}
    cv_skills = list(profile.get("technical_skills") or [])
    role_query = query.strip() or (d.get("job") or {}).get("role") or (profile.get("job_titles") or [""])[0] or ""
    if not role_query and cv_skills:
        role_query = cv_skills[0]

    raw_jobs, warnings = await _fetch_live_jobs(role_query)
    scored = [_score_job_against_skills(j, cv_skills, role_query) for j in raw_jobs]
    scored.sort(key=lambda j: (j["match_score"], len(j["matched_skills"])), reverse=True)
    return {
        "resume_id": id,
        "resume_name": r.name,
        "query": role_query,
        "skills_used": cv_skills[:16],
        "total": len(scored),
        "jobs": scored[:30],
        "warnings": warnings,
    }


@router.post("/resumes/{id}/job-match")
async def compare(id: int, job: Job, db=Depends(get_db)):
    r = find(db, id)
    if "ats" not in r.data:
        raise HTTPException(409, "Analyze your resume first")
    target = validate(job)
    m = await engine.compare(r.data, target)
    r.data = {**r.data, "match": m, "job": target}
    r.data = {**r.data, "plan": blueprint(r.data)}
    db.commit()
    return m


@router.post("/resumes/{id}/improve")
async def improve(id: int, db=Depends(get_db)):
    r = find(db, id)
    if "ats" not in r.data:
        raise HTTPException(409, "Analyze your resume first")
    result = await engine.improve(r.data)
    r.data = {**r.data, **result}
    db.commit()
    return result


def _ensure_extracted(r: Resume, db) -> dict:
    """Run lightweight, ATS-free text/profile extraction if not yet present."""
    d = dict(r.data or {})
    if d.get("text") and d.get("profile"):
        return d
    extracted = engine.extract(r.name, r.raw)
    profile = engine.parse(extracted["text"])
    skill_data = engine.skills(extracted["text"])
    profile = {**profile, **skill_data}
    d.update(
        text=extracted["text"],
        warnings=extracted.get("warnings", []),
        issues=extracted.get("issues", []),
        profile=profile,
        extracted_at=datetime.now(timezone.utc).isoformat(),
    )
    r.data = d
    db.commit()
    return d


@router.post("/resumes/{id}/extract")
def extract_resume_only(id: int, db=Depends(get_db)):
    """Lightweight resume extraction for Interview Studio — no ATS or LLM required."""
    r = find(db, id)
    try:
        d = _ensure_extracted(r, db)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    return {
        **summary(r),
        "text": d.get("text", ""),
        "profile": d.get("profile", {}),
        "warnings": d.get("warnings", []),
        "issues": d.get("issues", []),
        "claims": engine.claims(
            d.get("text", ""), d.get("profile", {}), d.get("confirmed", False)
        ),
    }


class ResumeRename(BaseModel):
    name: str = Field(min_length=1, max_length=200)


@router.patch("/resumes/{id}/meta")
def rename_resume(id: int, body: ResumeRename, db=Depends(get_db)):
    r = find(db, id)
    clean_name = Path(body.name.strip()).name[:200]
    if not clean_name:
        raise HTTPException(422, "Provide a valid resume name")
    ext = Path(r.name).suffix
    if ext and not clean_name.lower().endswith(ext.lower()):
        clean_name = clean_name + ext
    r.name = clean_name
    db.commit()
    return summary(r)


@router.post("/resumes/{id}/duplicate")
def duplicate_resume(id: int, db=Depends(get_db)):
    old = find(db, id)
    copy_name = f"{Path(old.name).stem}-copy{Path(old.name).suffix}"
    new_r = Resume(
        name=copy_name,
        raw=old.raw,
        parent=old.id,
        data=dict(old.data or {}),
        history=[
            *(old.history or []),
            {
                "stage": f"Duplicated from #{old.id}",
                "time": datetime.now(timezone.utc).isoformat(),
            },
        ],
    )
    db.add(new_r)
    db.commit()
    return summary(new_r)


class Practice(BaseModel):
    focus_mode: str = "practice"
    resume_id: int | None = None
    job: Job
    name: str = Field(min_length=1, max_length=120)
    interview_type: str = Field(max_length=64)
    difficulty: str = Field(max_length=32)
    duration_minutes: int


@router.post("/interviews/generate")
def generate(body: Practice, db=Depends(get_db)):
    if body.duration_minutes not in (10, 15, 30, 45, 60) or not body.job.role.strip():
        raise HTTPException(422, "Choose a role and supported duration")
    job = validate(body.job)
    r = find(db, body.resume_id) if body.resume_id else None
    profile: dict = {}
    if r is not None:
        try:
            d = _ensure_extracted(r, db)
            profile = dict(d.get("profile") or {})
        except ValueError as exc:
            raise HTTPException(422, f"Could not read resume: {exc}") from exc
    previous = (
        db.query(AIInterviewSession)
        .filter_by(
            interview_type=body.interview_type,
            difficulty=body.difficulty,
            status="completed",
        )
        .order_by(AIInterviewSession.id.desc())
        .first()
    )
    comparison = {}
    if r and profile:
        evidence = (
            (r.data or {}).get("match", {}).get("evidence")
            if job == (r.data or {}).get("job")
            else None
        )
        if job.get("description", "").strip() or job.get("required", "").strip():
            comparison = engine.match(
                engine.reviewed_text(profile), profile, job, evidence
            )
    else:
        comparison = {
            "missing": [s.strip() for s in body.job.required.split(",") if s.strip()]
        }
    profile.update(
        source_id=body.resume_id,
        gaps=comparison.get("missing", [])[:8],
        practice=(previous.report or {}).get("weak_areas", [])[:5] if previous else [],
    )
    plan = generate_interview_plan(
        target_role=body.job.role,
        interview_type=body.interview_type,
        difficulty=body.difficulty,
        duration_minutes=body.duration_minutes,
        primary_skills=profile.get("technical_skills", []),
        extracted_resume=profile,
    )
    snapshot = CandidateContext(
        profile=profile,
        job=job,
        difficulty=body.difficulty,
        history=[previous.id] if previous else [],
        improvement_areas=((r.data or {}).get("feedback", [])[:4] if r else []),
        unclear=comparison.get("clarify", []),
    ).snapshot()
    plan["context"] = snapshot
    plan["workflow_state"] = "READY"
    s = AIInterviewSession(
        candidate_name=body.name.strip(),
        focus_mode="strict" if body.focus_mode == "strict" else "practice",
        target_role=body.job.role.strip(),
        interview_type=body.interview_type,
        difficulty=body.difficulty,
        duration_minutes=body.duration_minutes,
        job_description=body.job.description,
        current_designation="",
        years_experience=profile.get("years_experience") or 0,
        primary_skills=profile.get("technical_skills", []),
        secondary_skills=profile.get("soft_skills", []),
        extracted_resume=profile,
        interview_plan=plan,
        resume_filename=r.name if r else None,
        status="setup",
    )
    db.add(s)
    db.commit()
    return {
        "id": s.id,
        "workflow_state": "READY",
        "plan": {
            k: v
            for k, v in plan.items()
            if k != "context" and (k != "questions" or s.focus_mode != "strict")
        },
    }


@router.post("/interviews/{id}/retry")
def retry(
    id: int,
    weak: bool = False,
    question: int | None = None,
    similar: bool = False,
    db=Depends(get_db),
):
    old = db.get(AIInterviewSession, id)
    if not old:
        raise HTTPException(404, "Interview unavailable")
    attrs = {
        k: getattr(old, k)
        for k in [
            "candidate_name",
            "target_role",
            "interview_type",
            "difficulty",
            "duration_minutes",
            "job_description",
            "current_designation",
            "years_experience",
            "primary_skills",
            "secondary_skills",
            "interview_plan",
            "extracted_resume",
            "focus_mode",
            "preferred_language",
        ]
    }
    if weak:
        attrs["extracted_resume"] = {
            **attrs["extracted_resume"],
            "practice": (old.report or {}).get("weak_areas", [])[:6],
        }
    if question is not None:
        turn = next((t for t in old.turns if t.id == question), None)
        if not turn:
            raise HTTPException(404, "Question unavailable")
        plan = old.interview_plan or {}
        specs = plan.get("questions", [])
        spec = (
            specs[turn.question_index]
            if turn.question_index < len(specs)
            else {
                "competency": turn.section_name,
                "purpose": "Retry",
                "evidence": "",
                "expected": "Relevant example",
            }
        )
        attrs["interview_plan"] = {
            **plan,
            "retry": turn.question_text,
            "similar": similar,
            "sections": [
                dict(
                    index=0,
                    name=turn.section_name,
                    planned_questions=1,
                    focus=spec["purpose"],
                )
            ],
            "questions": [spec],
            "total_core_questions": 1,
        }
    s = AIInterviewSession(**attrs)
    db.add(s)
    db.commit()
    return {"id": s.id}


@router.get("/interviews/{id}/report.pdf")
def pdf_report(id: int, db=Depends(get_db)):
    s = db.get(AIInterviewSession, id)
    if not s or not s.report:
        raise HTTPException(404, "Report unavailable")
    report = s.report
    lines = [
        "SpeakPro AI Interview Studio",
        s.target_role,
        s.interview_type,
        report.get("note", ""),
        "Practice score "
        + str(s.overall_score if s.overall_score is not None else "Unavailable"),
    ]
    for k, v in report.get("rubric", {}).items():
        lines.append(
            k.replace("_", " ").title()
            + " - "
            + str(v if v is not None else "Unavailable")
        )
    for key in ("strengths", "weak_areas", "recommended_improvements"):
        lines.extend([key.replace("_", " ").title(), *report.get(key, [])])
    for q in report.get("questions", []):
        lines.extend(
            [
                "",
                q["question"],
                q.get("answer") or "Unanswered",
                q.get("feedback"),
                q.get("evidence"),
                *q.get("inaccuracies", []),
                q.get("technical_explanation"),
                *q.get("missing_concepts", []),
                q.get("suggested_answer"),
                *q.get("study", []),
            ]
        )
    for day in report.get("improvement_plan", []):
        lines.append(f"Day {day['day']} - {day['topic']} - {day['activity']}")
    return Response(
        engine.export("\n".join(str(s) for s in lines if s), "pdf"),
        media_type="application/pdf",
        headers={"Content-Disposition": "attachment; filename=interview-report.pdf"},
    )
