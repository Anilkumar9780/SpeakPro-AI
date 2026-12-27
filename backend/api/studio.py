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
from backend.services.ai_interview_service import generate_interview_plan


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
        id=r.id, name=r.name, parent=r.parent, score=r.data.get("ats", {}).get("score")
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


@router.get("/resumes")
def versions(db=Depends(get_db)):
    return [
        summary(r)
        for r in db.query(Resume)
        .options(defer(Resume.raw))
        .order_by(Resume.id.desc())
        .yield_per(1)
    ]


@router.get("/resumes/{id}")
def read(id: int, db=Depends(get_db)):
    r = find(db, id)
    return {**summary(r), **r.data, "history": r.history}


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
            date=s.completed_at,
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


@router.post("/resumes/{id}/versions")
def save_version(id: int, body: Revision, db=Depends(get_db)):
    old = find(db, id)
    if not body.text.strip():
        raise HTTPException(422, "Resume cannot be blank")
    r = Resume(
        name=Path(old.name).stem + "-edited.docx",
        raw=engine.export(body.text, "docx"),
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
                r.data["text"],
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
        engine.export(r.data["text"], format),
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
            start = d.get("step", 0) if d.get("rules") == 1 else 0
            if target != d.get("job"):
                start = min(4, start)
            if start == 8 and not d.get("ai_available"):
                start = 5
            d.update(job=target, rules=1)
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
    return engine.ats(r.data)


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


class Practice(BaseModel):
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
    if r and not r.data.get("confirmed"):
        raise HTTPException(409, "Confirm resume information first")
    profile = dict(r.data["profile"]) if r else {}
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
    if r:
        evidence = (
            r.data.get("match", {}).get("evidence")
            if job == r.data.get("job")
            else None
        )
        comparison = engine.match(r.data["text"], profile, job, evidence)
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
    s = AIInterviewSession(
        candidate_name=body.name,
        target_role=body.job.role,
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
    return {"id": s.id, "plan": plan}


@router.post("/interviews/{id}/retry")
def retry(id: int, weak: bool = False, db=Depends(get_db)):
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
                q.get("technical_explanation"),
                *q.get("missing_concepts", []),
                q.get("suggested_answer"),
                *q.get("study", []),
            ]
        )
    return Response(
        engine.export("\n".join(str(s) for s in lines if s), "pdf"),
        media_type="application/pdf",
        headers={"Content-Disposition": "attachment; filename=interview-report.pdf"},
    )
