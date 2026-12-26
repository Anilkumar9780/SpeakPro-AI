"use client";

import { backendFetch } from "@/lib/api";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FileText,
  ShieldCheck,
  Sparkles,
  Upload,
} from "lucide-react";
import { API_BASE } from "@/lib/api";
import { INTERVIEW_TYPES, ROLE_SUGGESTIONS } from "@/lib/aiInterviewTypes";

const STEP_LABELS = [
  "Candidate Details",
  "Resume Analysis",
  "Interview Config",
  "Device Check",
  "Screen Sharing",
  "Start Interview",
];

const DIFFICULTIES = ["Beginner", "Junior", "Intermediate", "Senior", "Lead", "Expert"];
const DURATIONS = [15, 30, 45, 60];

function SetupWizardContent() {
  const router = useRouter();
  const params = useSearchParams();
  const initialType = params.get("type") || "Technical Interview";
  const existingIdParam = params.get("id");

  const [step, setStep] = useState(1); // 1..3 here; 4..6 on /device-check
  const [interviewId, setInterviewId] = useState<number | null>(
    existingIdParam ? Number(existingIdParam) : null
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Step 1 fields
  const [fullName, setFullName] = useState("Anil Kumar");
  const [email, setEmail] = useState("");
  const [targetRole, setTargetRole] = useState("Full Stack Developer");
  const [roleSearch, setRoleSearch] = useState("");
  const [yearsExp, setYearsExp] = useState(3);
  const [designation, setDesignation] = useState("Software Developer");
  const [primarySkills, setPrimarySkills] = useState<string[]>(["React.js", "Next.js", "TypeScript", "Node.js"]);
  const [secondarySkillsText, setSecondarySkillsText] = useState("Docker, Redis, PostgreSQL");
  const [language, setLanguage] = useState("English");
  const [difficulty, setDifficulty] = useState("Intermediate");
  const [duration, setDuration] = useState(30);

  // Step 2 fields
  const [jobDescription, setJobDescription] = useState("");
  const [uploading, setUploading] = useState(false);
  const [resumeFilename, setResumeFilename] = useState<string | null>(null);
  const [resumeBanner, setResumeBanner] = useState<string | null>(null);
  const [extracted, setExtracted] = useState<Record<string, any>>({});
  const [dragOver, setDragOver] = useState(false);

  // Step 3 fields
  const [interviewType, setInterviewType] = useState(initialType);
  const [focusMode, setFocusMode] = useState<"practice" | "strict">("practice");
  const [plan, setPlan] = useState<{ total_core_questions?: number; sections?: any[] }>({});

  useEffect(() => {
    if (!existingIdParam) return;
    backendFetch(`${API_BASE}/api/v1/interviews/${existingIdParam}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setInterviewId(d.id);
        setFullName(d.candidate_name || "");
        setEmail(d.candidate_email || "");
        setTargetRole(d.target_role || "Full Stack Developer");
        setYearsExp(d.years_experience ?? 2);
        setDesignation(d.current_designation || "");
        setPrimarySkills(d.primary_skills || []);
        setSecondarySkillsText((d.secondary_skills || []).join(", "));
        setLanguage(d.preferred_language || "English");
        setDifficulty(d.difficulty || "Intermediate");
        setDuration(d.duration_minutes || 30);
        setInterviewType(d.interview_type || "Technical Interview");
        setFocusMode(d.focus_mode || "practice");
        setJobDescription(d.job_description || "");
        setResumeFilename(d.resume_filename || null);
        setExtracted(d.extracted_resume || {});
        setPlan(d.interview_plan || {});
      })
      .catch(() => {});
  }, [existingIdParam]);

  const progressPct = Math.round((step / 6) * 100);

  const ensureCreatedOrUpdated = async (): Promise<number | null> => {
    if (!fullName.trim() || !targetRole.trim()) {
      setError("Full Name and Target Job Role are required.");
      return null;
    }
    setSaving(true);
    setError(null);
    const secSkills = secondarySkillsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const payload = {
      candidate_name: fullName.trim(),
      candidate_email: email.trim() || null,
      interview_type: interviewType,
      target_role: targetRole.trim(),
      years_experience: Number(yearsExp) || 0,
      current_designation: designation.trim() || "Software Developer",
      primary_skills: primarySkills,
      secondary_skills: secSkills,
      preferred_language: language,
      difficulty,
      duration_minutes: duration,
      focus_mode: focusMode,
      job_description: jobDescription,
      extracted_resume: extracted,
    };
    try {
      const url = interviewId
        ? `${API_BASE}/api/v1/interviews/${interviewId}`
        : `${API_BASE}/api/v1/interviews`;
      const method = interviewId ? "PATCH" : "POST";
      const res = await backendFetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Failed to save interview setup.");
      setInterviewId(data.id);
      setPlan(data.interview_plan || {});
      return data.id;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save setup.");
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleResumeUpload = async (file: File) => {
    if (file.size > 10 * 1024 * 1024) {
      setError("Resume file exceeds 10 MB limit.");
      return;
    }
    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".pdf") && !lower.endsWith(".docx")) {
      setError("Only .pdf and .docx resumes are supported.");
      return;
    }
    setError(null);
    setUploading(true);
    try {
      let id = interviewId;
      if (!id) {
        id = await ensureCreatedOrUpdated();
        if (!id) return;
      }
      const form = new FormData();
      form.append("interview_id", String(id));
      form.append("job_description", jobDescription);
      form.append("resume_file", file);
      const res = await backendFetch(`${API_BASE}/api/v1/interviews/resume`, {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Resume extraction failed.");
      setResumeFilename(data.filename || file.name);
      setExtracted(data.extracted_resume || {});
      setPlan(data.interview_plan || {});
      setResumeBanner(data.message || "We have analyzed your resume and prepared a personalized interview.");
      const skills = data.extracted_resume?.technical_skills || [];
      if (skills.length > 0) {
        setPrimarySkills((prev) => Array.from(new Set([...prev, ...skills])).slice(0, 14));
      }
      if (data.extracted_resume?.candidate_name) {
        setFullName(data.extracted_resume.candidate_name);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to analyze resume.");
    } finally {
      setUploading(false);
    }
  };

  const toggleSkillChip = (skill: string) => {
    setPrimarySkills((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill]
    );
  };

  const filteredRoles = ROLE_SUGGESTIONS.filter((r) =>
    r.toLowerCase().includes(roleSearch.toLowerCase())
  );

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* 6-Step Onboarding Progress Stepper */}
      <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-indigo-400">
            Step {step} of 6 — {STEP_LABELS[step - 1]}
          </span>
          <span className="text-muted-foreground font-mono">{progressPct}% complete</span>
        </div>
        <div className="w-full h-1.5 rounded-full bg-muted overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {STEP_LABELS.map((label, idx) => {
            const sNum = idx + 1;
            const done = sNum < step;
            const active = sNum === step;
            return (
              <div
                key={label}
                className={`text-[11px] px-2 py-1.5 rounded-lg border flex items-center gap-1.5 ${
                  done
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                    : active
                    ? "border-indigo-500/40 bg-indigo-500/15 text-indigo-400 font-semibold"
                    : "border-border text-muted-foreground"
                }`}
              >
                {done ? <Check className="h-3 w-3 shrink-0" /> : <span className="font-mono">{sNum}.</span>}
                <span className="truncate">{label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-400">
          {error}
        </div>
      )}

      {/* STEP 1: Candidate Information */}
      {step === 1 && (
        <div className="rounded-2xl border border-border bg-card p-6 space-y-5">
          <div>
            <h1 className="text-xl font-bold">Candidate Registration</h1>
            <p className="text-xs text-muted-foreground">
              Tell Alex about your background and target role for a tailored interview.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-medium">Full Name *</label>
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
                placeholder="e.g. Anil Kumar"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium">Email Address (Optional)</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
                placeholder="anil@example.com"
              />
            </div>

            <div className="space-y-1 md:col-span-2">
              <label className="text-xs font-medium">Target Job Role * (Searchable or Custom)</label>
              <input
                value={roleSearch || targetRole}
                onChange={(e) => {
                  setRoleSearch(e.target.value);
                  setTargetRole(e.target.value);
                }}
                className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
                placeholder="Type to search or enter a custom role..."
              />
              <div className="flex flex-wrap gap-1.5 pt-1.5">
                {filteredRoles.slice(0, 6).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      setTargetRole(r);
                      setRoleSearch("");
                    }}
                    className={`text-[11px] px-2.5 py-1 rounded-full border transition-colors ${
                      targetRole === r
                        ? "border-indigo-500 bg-indigo-500/15 text-indigo-400"
                        : "border-border text-muted-foreground hover:bg-muted"
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium">Total Years of Experience</label>
              <input
                type="number"
                min={0}
                max={40}
                step={0.5}
                value={yearsExp}
                onChange={(e) => setYearsExp(parseFloat(e.target.value) || 0)}
                className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium">Current Designation</label>
              <input
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium">Interview Difficulty</label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
              >
                {DIFFICULTIES.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium">Interview Duration</label>
              <select
                value={duration}
                onChange={(e) => setDuration(parseInt(e.target.value, 10))}
                className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
              >
                {DURATIONS.map((m) => (
                  <option key={m} value={m}>{m} minutes</option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium">Preferred Language</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
              >
                <option value="English">English</option>
                <option value="English (Indian Accent Friendly)">English (Indian Accent Friendly)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium">Secondary Skills (comma-separated)</label>
              <input
                value={secondarySkillsText}
                onChange={(e) => setSecondarySkillsText(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={async () => {
                const id = await ensureCreatedOrUpdated();
                if (id) setStep(2);
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold disabled:opacity-50"
            >
              {saving ? "Saving..." : "Continue to Resume Analysis"} <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: Resume & JD Upload */}
      {step === 2 && (
        <div className="rounded-2xl border border-border bg-card p-6 space-y-5">
          <div>
            <h1 className="text-xl font-bold">CV &amp; Job Description Analysis</h1>
            <p className="text-xs text-muted-foreground">
              Upload your PDF or DOCX resume (max 10 MB). Extracted locally—never sent to external APIs.
            </p>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const f = e.dataTransfer.files?.[0];
              if (f) handleResumeUpload(f);
            }}
            className={`rounded-xl border-2 border-dashed p-6 text-center space-y-3 transition-colors ${
              dragOver ? "border-indigo-500 bg-indigo-500/10" : "border-border bg-muted/20"
            }`}
          >
            <Upload className="h-8 w-8 mx-auto text-indigo-400" />
            <div className="text-sm font-medium">
              {uploading
                ? "Analyzing resume locally..."
                : resumeFilename
                ? `Uploaded: ${resumeFilename}`
                : "Drag and drop your PDF or DOCX resume here"}
            </div>
            <label className="inline-block px-4 py-2 rounded-lg border border-border bg-card hover:bg-muted text-xs font-medium cursor-pointer">
              Choose PDF / DOCX File
              <input
                type="file"
                accept=".pdf,.docx"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleResumeUpload(f);
                }}
              />
            </label>
          </div>

          {resumeBanner && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-400 flex items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>{resumeBanner}</span>
            </div>
          )}

          {/* Extracted & Selectable Skills Chips */}
          <div className="space-y-2">
            <label className="text-xs font-medium">Confirmed Technical Skills (Click to toggle)</label>
            <div className="flex flex-wrap gap-2">
              {Array.from(
                new Set([
                  ...primarySkills,
                  ...(extracted.technical_skills || []),
                  "React.js",
                  "Next.js",
                  "TypeScript",
                  "Node.js",
                  "MongoDB",
                  "AWS",
                  "Docker",
                  "FastAPI",
                ])
              ).map((sk) => {
                const selected = primarySkills.includes(sk);
                return (
                  <button
                    key={sk}
                    type="button"
                    onClick={() => toggleSkillChip(sk)}
                    className={`px-3 py-1 rounded-full text-xs border transition-colors ${
                      selected
                        ? "border-indigo-500 bg-indigo-500/20 text-indigo-300 font-medium"
                        : "border-border text-muted-foreground hover:bg-muted"
                    }`}
                  >
                    {sk}
                  </button>
                );
              })}
            </div>
          </div>

          {Array.isArray(extracted.projects) && extracted.projects.length > 0 && (
            <div className="space-y-1">
              <label className="text-xs font-medium">Extracted Projects (Editable)</label>
              <textarea
                rows={3}
                value={(extracted.projects || []).join("\n")}
                onChange={(e) =>
                  setExtracted((prev) => ({
                    ...prev,
                    projects: e.target.value.split("\n").map((s) => s.trim()).filter(Boolean),
                  }))
                }
                className="w-full px-3 py-2 rounded-lg bg-background border border-border text-xs"
              />
            </div>
          )}

          <div className="space-y-1">
            <label className="text-xs font-medium">Job Description (Optional)</label>
            <textarea
              rows={3}
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              placeholder="Paste the job description to tailor role-specific questions..."
              className="w-full px-3 py-2 rounded-lg bg-background border border-border text-xs"
            />
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-border text-xs font-medium hover:bg-muted"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={async () => {
                const id = await ensureCreatedOrUpdated();
                if (id) setStep(3);
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold"
            >
              Continue to Configuration <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: Interview Configuration */}
      {step === 3 && (
        <div className="rounded-2xl border border-border bg-card p-6 space-y-5">
          <div>
            <h1 className="text-xl font-bold">Interview Configuration</h1>
            <p className="text-xs text-muted-foreground">
              Choose Practice Mode or Strict Mock Interview Mode and review your 6-section plan.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-medium">Interview Type</label>
              <select
                value={interviewType}
                onChange={(e) => setInterviewType(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
              >
                {INTERVIEW_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium">Interview Focus Mode</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setFocusMode("practice")}
                  className={`p-3 rounded-xl border text-left text-xs ${
                    focusMode === "practice"
                      ? "border-indigo-500 bg-indigo-500/15"
                      : "border-border hover:bg-muted"
                  }`}
                >
                  <div className="font-semibold">Practice Mode</div>
                  <div className="text-[10px] text-muted-foreground mt-0.5">
                    Camera &amp; screen share optional, flexible fullscreen
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setFocusMode("strict")}
                  className={`p-3 rounded-xl border text-left text-xs ${
                    focusMode === "strict"
                      ? "border-violet-500 bg-violet-500/15"
                      : "border-border hover:bg-muted"
                  }`}
                >
                  <div className="font-semibold flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5 text-violet-400" /> Strict Mock
                  </div>
                  <div className="text-[10px] text-muted-foreground mt-0.5">
                    Camera, mic, screen share &amp; fullscreen required
                  </div>
                </button>
              </div>
            </div>
          </div>

          {/* 6-Section Interview Plan Preview */}
          <div className="rounded-xl border border-border bg-muted/20 p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5 text-indigo-400" /> Personalized 6-Section Plan
              </span>
              <span className="text-indigo-400">
                ~{plan.total_core_questions ?? 12} core questions • {duration} min
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(plan.sections || []).map((sec: any) => (
                <div key={sec.index} className="rounded-lg border border-border bg-card p-2.5 text-xs">
                  <div className="font-medium">
                    {sec.index + 1}. {sec.name} ({sec.planned_questions} Qs)
                  </div>
                  <div className="text-[10px] text-muted-foreground mt-0.5">{sec.focus}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-border text-xs font-medium hover:bg-muted"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={async () => {
                const id = await ensureCreatedOrUpdated();
                if (id) router.push(`/ai-interview/device-check?id=${id}`);
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-sm font-semibold"
            >
              Proceed to Device Check <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AIInterviewSetupPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-muted-foreground">Loading interview setup...</div>}>
      <SetupWizardContent />
    </Suspense>
  );
}
