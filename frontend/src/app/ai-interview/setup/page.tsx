"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import { API_BASE, apiFetch, backendFetch } from "@/lib/api";
import { INTERVIEW_TYPES, ROLE_SUGGESTIONS } from "@/lib/aiInterviewTypes";

type WizardState =
  | "DRAFT"
  | "RESUME_SELECTED"
  | "DETAILS_COMPLETED"
  | "PREPARING"
  | "READY"
  | "STARTING"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "FAILED";

type ResumeItem = {
  id: number;
  name: string;
  role?: string | null;
  confirmed?: boolean;
  score?: number | null;
};

type ExtractedProfile = {
  full_name?: string;
  email?: string;
  technical_skills?: string[];
  soft_skills?: string[];
  years_experience?: number | null;
  job_titles?: string[];
  companies?: string[];
};

type PlanSection = {
  index: number;
  name: string;
  planned_questions: number;
  focus: string;
};

const STEP_TITLES = [
  "Resume",
  "Job Details",
  "AI Preparation",
  "Ready to Start",
];

const DIFFICULTIES = [
  "Beginner",
  "Junior",
  "Intermediate",
  "Senior",
  "Lead",
  "Expert",
];

const DURATIONS = [10, 15, 30, 45, 60];
const DRAFT_KEY = "speakpro_interview_wizard_draft_v1";

function InterviewWizardContent() {
  const router = useRouter();
  const params = useSearchParams();
  const resumeIdParam = params.get("resumeId");
  const existingIdParam = params.get("id");
  const initialType = params.get("type") || "Technical Interview";

  const [step, setStep] = useState(1);
  const [workflowState, setWorkflowState] = useState<WizardState>("DRAFT");
  const [error, setError] = useState<string | null>(null);

  // Step 1: Resume (completely optional, zero ATS requirement!)
  const [resumes, setResumes] = useState<ResumeItem[]>([]);
  const [loadingResumes, setLoadingResumes] = useState(true);
  const [selectedResumeId, setSelectedResumeId] = useState<number | null>(
    resumeIdParam ? Number(resumeIdParam) : null
  );
  const [uploading, setUploading] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [extractedProfile, setExtractedProfile] =
    useState<ExtractedProfile | null>(null);
  const [dragOver, setDragOver] = useState(false);

  // Step 2: Job Details
  const [candidateName, setCandidateName] = useState("");
  const [targetRole, setTargetRole] = useState("");
  const [roleSearch, setRoleSearch] = useState("");
  const [interviewType, setInterviewType] = useState(initialType);
  const [difficulty, setDifficulty] = useState("Intermediate");
  const [duration, setDuration] = useState(30);
  const [focusMode, setFocusMode] = useState<"practice" | "strict">("practice");
  const [jobDescription, setJobDescription] = useState("");

  // Step 3 & 4: AI Preparation & Ready
  const [interviewId, setInterviewId] = useState<number | null>(
    existingIdParam ? Number(existingIdParam) : null
  );
  const [prepStage, setPrepStage] = useState("");
  const [prepProgress, setPrepProgress] = useState(0);
  const [plan, setPlan] = useState<{
    total_core_questions?: number;
    sections?: PlanSection[];
  } | null>(null);
  const preparingRef = useRef(false);

  // Load user's name + existing resumes
  useEffect(() => {
    apiFetch<{ full_name: string }>("/api/v1/auth/me")
      .then((u) => {
        if (u?.full_name) {
          setCandidateName((prev) => prev || u.full_name);
        }
      })
      .catch(() => {});

    apiFetch<ResumeItem[]>("/api/v1/resumes")
      .then((list) => setResumes(list || []))
      .catch(() => {})
      .finally(() => setLoadingResumes(false));
  }, []);

  // Restore saved draft on mount (unless explicitly loading an existing interview or resumeId)
  useEffect(() => {
    if (existingIdParam) {
      apiFetch<any>(`/api/v1/interviews/${existingIdParam}`)
        .then((d) => {
          if (!d) return;
          setInterviewId(d.id);
          setCandidateName(d.candidate_name || "");
          setTargetRole(d.target_role || "");
          setInterviewType(d.interview_type || "Technical Interview");
          setDifficulty(d.difficulty || "Intermediate");
          setDuration(d.duration_minutes || 30);
          setFocusMode(d.focus_mode === "strict" ? "strict" : "practice");
          setJobDescription(d.job_description || "");
          setPlan(d.interview_plan || null);
          const sourceId = d.extracted_resume?.source_id;
          if (sourceId) setSelectedResumeId(Number(sourceId));
          setWorkflowState("READY");
          setStep(4);
        })
        .catch(() => setError("Could not load the selected interview."));
      return;
    }

    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const draft = JSON.parse(raw);
        if (!resumeIdParam && draft.selectedResumeId) {
          setSelectedResumeId(Number(draft.selectedResumeId));
        }
        if (draft.candidateName) setCandidateName(draft.candidateName);
        if (draft.targetRole) setTargetRole(draft.targetRole);
        if (draft.interviewType) setInterviewType(draft.interviewType);
        if (draft.difficulty) setDifficulty(draft.difficulty);
        if (draft.duration) setDuration(Number(draft.duration));
        if (draft.focusMode) setFocusMode(draft.focusMode);
        if (draft.jobDescription) setJobDescription(draft.jobDescription);
      }
    } catch {
      // ignore invalid draft
    }

    if (resumeIdParam) {
      const rid = Number(resumeIdParam);
      if (rid > 0) {
        setSelectedResumeId(rid);
        setWorkflowState("RESUME_SELECTED");
        void extractSelectedResume(rid);
      }
    }
  }, [existingIdParam, resumeIdParam]);

  // Persist draft across refreshes
  useEffect(() => {
    if (existingIdParam || interviewId) return;
    try {
      localStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({
          selectedResumeId,
          candidateName,
          targetRole,
          interviewType,
          difficulty,
          duration,
          focusMode,
          jobDescription,
        })
      );
    } catch {
      // ignore storage errors
    }
  }, [
    existingIdParam,
    interviewId,
    selectedResumeId,
    candidateName,
    targetRole,
    interviewType,
    difficulty,
    duration,
    focusMode,
    jobDescription,
  ]);

  const extractSelectedResume = async (rid: number) => {
    setExtracting(true);
    setError(null);
    try {
      const data = await apiFetch<{
        profile?: ExtractedProfile;
        role?: string | null;
      }>(`/api/v1/resumes/${rid}/extract`, { method: "POST" });
      if (data?.profile) {
        setExtractedProfile(data.profile);
        if (data.profile.full_name) {
          setCandidateName((prev) => prev || data.profile?.full_name || "");
        }
        if (data.role) {
          setTargetRole((prev) => prev || data.role || "");
        }
      }
      setWorkflowState("RESUME_SELECTED");
    } catch (err) {
      setError(
        err instanceof Error
          ? `Resume text could not be read automatically (${err.message}). You can still continue without it or choose another file.`
          : "Could not read resume text automatically. You can still continue."
      );
    } finally {
      setExtracting(false);
    }
  };

  const handleUploadFile = async (file: File) => {
    if (file.size === 0 || file.size > 10 * 1024 * 1024) {
      setError("Choose a non-empty PDF or DOCX file up to 10 MB.");
      return;
    }
    if (!/\.(pdf|docx)$/i.test(file.name)) {
      setError("Only PDF and DOCX resumes are supported.");
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await backendFetch(`${API_BASE}/api/v1/resumes/upload`, {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok || !data?.id) {
        throw new Error(data?.detail || "Upload failed. Please try again.");
      }
      setResumes((prev) => [data, ...prev.filter((r) => r.id !== data.id)]);
      setSelectedResumeId(data.id);
      setWorkflowState("RESUME_SELECTED");
      await extractSelectedResume(data.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const runPreparation = async () => {
    if (preparingRef.current) return;
    if (!candidateName.trim() || !targetRole.trim()) {
      setError("Candidate Name and Target Job Role are required.");
      setStep(2);
      return;
    }
    preparingRef.current = true;
    setError(null);
    setStep(3);
    setWorkflowState("PREPARING");

    try {
      let sid = interviewId;
      if (!sid) {
        setPrepStage("Creating personalized interview session...");
        setPrepProgress(25);
        const created = await apiFetch<{
          id: number;
          workflow_state?: WizardState;
          plan: { total_core_questions?: number; sections?: PlanSection[] };
        }>("/api/v1/interviews/generate", {
          method: "POST",
          body: JSON.stringify({
            resume_id: selectedResumeId,
            focus_mode: focusMode,
            job: {
              role: targetRole.trim(),
              description: jobDescription.trim(),
              level: difficulty,
              industry: "",
              required: "",
            },
            name: candidateName.trim(),
            interview_type: interviewType,
            difficulty,
            duration_minutes: duration,
          }),
        });
        sid = created.id;
        setInterviewId(sid);
        setPlan(created.plan || null);
      }

      setPrepStage("Generating tailored questions & warming interviewer voice...");
      setPrepProgress(65);

      const prepRes = await backendFetch(
        `${API_BASE}/api/v1/interviews/${sid}/prepare`,
        { method: "POST", signal: AbortSignal.timeout(90000) }
      );
      if (!prepRes.ok) {
        throw new Error(
          `Voice preparation returned HTTP ${prepRes.status}. You can retry or proceed to device check.`
        );
      }

      setPrepStage("Interview ready!");
      setPrepProgress(100);
      setWorkflowState("READY");
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {
        // ignore
      }
      setStep(4);
    } catch (err) {
      setWorkflowState("FAILED");
      setError(
        err instanceof Error
          ? err.message
          : "Preparation failed. Please retry."
      );
    } finally {
      preparingRef.current = false;
    }
  };

  const selectedResume = resumes.find((r) => r.id === selectedResumeId);
  const filteredRoles = ROLE_SUGGESTIONS.filter((r) =>
    r.toLowerCase().includes(roleSearch.toLowerCase())
  );

  return (
    <div className="max-w-4xl mx-auto p-4 md:p-8 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <Link
            href="/ai-interview?tab=3"
            className="text-xs text-violet-400 hover:underline inline-flex items-center gap-1 mb-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to AI Interviews
          </Link>
          <h1 className="text-2xl font-bold tracking-tight">
            Start New AI Interview
          </h1>
          <p className="text-xs text-muted-foreground">
            No ATS optimization required — start practicing right away with any
            resume or without one.
          </p>
        </div>
        <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full border border-violet-500/30 bg-violet-500/10 text-violet-300">
          State: {workflowState}
        </span>
      </div>

      {/* Horizontal 4-Step Stepper */}
      <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-violet-400">
            Step {step} of 4 — {STEP_TITLES[step - 1]}
          </span>
          <span className="text-muted-foreground font-mono">
            {Math.round((step / 4) * 100)}%
          </span>
        </div>
        <div className="w-full h-1.5 rounded-full bg-muted overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-violet-500 to-indigo-500 transition-all duration-300"
            style={{ width: `${(step / 4) * 100}%` }}
          />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {STEP_TITLES.map((title, idx) => {
            const num = idx + 1;
            const done = num < step;
            const active = num === step;
            return (
              <button
                key={title}
                type="button"
                disabled={num > step || step === 3}
                onClick={() => {
                  if (num < step && step !== 3) setStep(num);
                }}
                className={`text-xs px-3 py-2 rounded-xl border flex items-center gap-2 transition-colors ${
                  done
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                    : active
                      ? "border-violet-500/50 bg-violet-500/15 text-violet-300 font-semibold"
                      : "border-border text-muted-foreground opacity-60"
                }`}
              >
                {done ? (
                  <Check className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <span className="font-mono">{num}.</span>
                )}
                <span className="truncate">{title}</span>
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-400"
        >
          {error}
        </div>
      )}

      {/* STEP 1: Resume */}
      {step === 1 && (
        <section className="rounded-2xl border border-border bg-card p-6 space-y-5">
          <div>
            <h2 className="text-lg font-bold">Choose a Resume (Optional)</h2>
            <p className="text-xs text-muted-foreground">
              Upload a new PDF/DOCX, pick an existing resume from My Resumes, or
              practice without a resume. No ATS check is required.
            </p>
          </div>

          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const f = e.dataTransfer.files?.[0];
              if (f) void handleUploadFile(f);
            }}
            className={`block rounded-xl border-2 border-dashed p-7 text-center cursor-pointer transition-colors ${
              dragOver
                ? "border-violet-500 bg-violet-500/10"
                : "border-border hover:border-violet-500/50 bg-muted/20"
            }`}
          >
            <UploadCloud className="h-8 w-8 mx-auto text-violet-400 mb-2" />
            <div className="text-sm font-medium">
              {uploading
                ? "Uploading resume..."
                : "Drag and drop PDF or DOCX here, or click to browse"}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">
              Max 10 MB • Processed 100% locally on your computer
            </p>
            <input
              type="file"
              accept=".pdf,.docx"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUploadFile(f);
                e.target.value = "";
              }}
            />
          </label>

          {/* Existing Resumes List */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Or Select Existing Resume
            </h3>
            {loadingResumes ? (
              <div className="text-xs text-muted-foreground py-3">
                Loading your resumes...
              </div>
            ) : resumes.length === 0 ? (
              <div className="text-xs text-muted-foreground py-3">
                No saved resumes yet. Upload one above or continue without a
                resume.
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 gap-2.5">
                {resumes.map((r) => {
                  const active = selectedResumeId === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        setSelectedResumeId(r.id);
                        setWorkflowState("RESUME_SELECTED");
                        void extractSelectedResume(r.id);
                      }}
                      className={`text-left p-3.5 rounded-xl border flex items-center gap-3 transition-colors ${
                        active
                          ? "border-violet-500 bg-violet-500/10"
                          : "border-border hover:bg-muted/40"
                      }`}
                    >
                      <FileText className="h-5 w-5 text-violet-400 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium truncate">
                          {r.name}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          #{r.id} {r.role ? `• ${r.role}` : "• Ready for interview"}
                        </div>
                      </div>
                      {active && (
                        <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {extracting && (
            <div className="p-3 rounded-xl bg-violet-500/10 border border-violet-500/20 text-xs text-violet-300 flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              Reading resume skills and experience...
            </div>
          )}

          {extractedProfile && selectedResumeId && !extracting && (
            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 space-y-2">
              <div className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4" />
                Resume ready: {selectedResume?.name}
              </div>
              {extractedProfile.technical_skills &&
                extractedProfile.technical_skills.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {extractedProfile.technical_skills.slice(0, 12).map((s) => (
                      <span
                        key={s}
                        className="text-[11px] px-2 py-0.5 rounded-full bg-background/60 border border-emerald-500/20"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                )}
            </div>
          )}

          <div className="flex items-center justify-between pt-2 gap-3 flex-wrap">
            <button
              type="button"
              onClick={() => {
                setSelectedResumeId(null);
                setExtractedProfile(null);
                setStep(2);
              }}
              className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-4"
            >
              Continue without resume
            </button>
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold"
            >
              Continue to Job Details <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {/* STEP 2: Job Details */}
      {step === 2 && (
        <section className="rounded-2xl border border-border bg-card p-6 space-y-5">
          <div>
            <h2 className="text-lg font-bold">Job Details &amp; Preferences</h2>
            <p className="text-xs text-muted-foreground">
              Tell Alex what role you are targeting so questions match real
              expectations.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-medium">Candidate Name *</label>
              <input
                value={candidateName}
                onChange={(e) => setCandidateName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
                placeholder="e.g. Anil Kumar"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium">Interview Type</label>
              <select
                value={interviewType}
                onChange={(e) => setInterviewType(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
              >
                {INTERVIEW_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1 md:col-span-2">
              <label className="text-xs font-medium">Target Job Role *</label>
              <input
                value={roleSearch || targetRole}
                onChange={(e) => {
                  setRoleSearch(e.target.value);
                  setTargetRole(e.target.value);
                }}
                className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
                placeholder="e.g. Senior Full Stack Developer"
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
                        ? "border-violet-500 bg-violet-500/15 text-violet-300"
                        : "border-border text-muted-foreground hover:bg-muted"
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium">Difficulty</label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
              >
                {DIFFICULTIES.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium">Duration</label>
              <select
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
              >
                {DURATIONS.map((m) => (
                  <option key={m} value={m}>
                    {m} minutes
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1 md:col-span-2">
              <label className="text-xs font-medium">
                Job Description (Optional)
              </label>
              <textarea
                rows={4}
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
                placeholder="Paste the job description to tailor questions even more closely..."
              />
            </div>

            <label className="md:col-span-2 flex items-center gap-2.5 p-3 rounded-xl border border-border bg-muted/20 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={focusMode === "strict"}
                onChange={(e) =>
                  setFocusMode(e.target.checked ? "strict" : "practice")
                }
              />
              <ShieldCheck className="h-4 w-4 text-violet-400 shrink-0" />
              <span>
                <strong>Strict Interview Mode</strong> — requires camera and
                screen sharing like a real proctored interview.
              </span>
            </label>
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
              disabled={!candidateName.trim() || !targetRole.trim()}
              onClick={() => {
                setWorkflowState("DETAILS_COMPLETED");
                void runPreparation();
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-white text-sm font-semibold"
            >
              Prepare AI Interview <Sparkles className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {/* STEP 3: AI Preparation */}
      {step === 3 && (
        <section className="rounded-2xl border border-border bg-card p-8 text-center space-y-5">
          {workflowState === "FAILED" ? (
            <>
              <div className="text-rose-400 font-semibold">
                Interview preparation encountered an issue
              </div>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                {error || "Check your local AI services and try again."}
              </p>
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="px-4 py-2 rounded-xl border border-border text-xs font-medium hover:bg-muted"
                >
                  Edit Details
                </button>
                <button
                  type="button"
                  onClick={() => void runPreparation()}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Retry Preparation
                </button>
                {interviewId && (
                  <button
                    type="button"
                    onClick={() =>
                      router.push(`/ai-interview/device-check?id=${interviewId}`)
                    }
                    className="px-4 py-2 rounded-xl border border-violet-500/40 text-violet-300 text-xs font-medium"
                  >
                    Continue to Device Check
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <Loader2 className="h-10 w-10 mx-auto text-violet-400 animate-spin" />
              <div className="space-y-1">
                <h2 className="text-lg font-bold">
                  Preparing your personalized interview
                </h2>
                <p className="text-xs text-muted-foreground">{prepStage}</p>
              </div>
              <div className="max-w-sm mx-auto h-2 rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-violet-500 to-indigo-500 transition-all duration-500"
                  style={{ width: `${prepProgress}%` }}
                />
              </div>
            </>
          )}
        </section>
      )}

      {/* STEP 4: Ready to Start */}
      {step === 4 && interviewId && (
        <section className="rounded-2xl border border-border bg-card p-6 space-y-5">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                <CheckCircle2 className="h-4 w-4" /> Interview Ready
              </span>
              <h2 className="text-xl font-bold">{targetRole}</h2>
              <p className="text-xs text-muted-foreground">
                {interviewType} • {difficulty} • {duration} minutes •{" "}
                {focusMode === "strict" ? "Strict Mode" : "Practice Mode"}
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Clock className="h-4 w-4 text-violet-400" />
              {plan?.total_core_questions || "Tailored"} core questions
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-xl border border-border bg-muted/20">
              <div className="text-muted-foreground mb-1">Candidate</div>
              <div className="font-semibold">{candidateName}</div>
            </div>
            <div className="p-3.5 rounded-xl border border-border bg-muted/20">
              <div className="text-muted-foreground mb-1">Resume Attached</div>
              <div className="font-semibold truncate">
                {selectedResume?.name || "None (Role-based interview)"}
              </div>
            </div>
          </div>

          {plan?.sections && plan.sections.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Planned Interview Sections
              </h3>
              <div className="grid sm:grid-cols-2 gap-2">
                {plan.sections.map((sec) => (
                  <div
                    key={sec.index}
                    className="p-3 rounded-xl border border-border text-xs flex items-center justify-between gap-2"
                  >
                    <span className="font-medium">{sec.name}</span>
                    <span className="text-muted-foreground shrink-0">
                      {sec.planned_questions} q
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-2 gap-3 flex-wrap">
            <Link
              href="/ai-interview?tab=3"
              className="px-4 py-2 rounded-xl border border-border text-xs font-medium hover:bg-muted"
            >
              Save for Later
            </Link>
            <button
              type="button"
              onClick={() => {
                setWorkflowState("STARTING");
                router.push(`/ai-interview/device-check?id=${interviewId}`);
              }}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-sm font-semibold shadow-lg"
            >
              Start AI Interview <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

export default function SetupWizardPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-sm text-muted-foreground">
          Loading interview setup...
        </div>
      }
    >
      <InterviewWizardContent />
    </Suspense>
  );
}
