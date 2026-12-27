"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronDown,
  Database,
  FileText,
  GraduationCap,
  Lightbulb,
  MapPin,
  Play,
  ShieldCheck,
  Sparkles,
  Trash2,
  UploadCloud,
} from "lucide-react";

export type ResumeVersionItem = {
  id: number;
  name: string;
  role?: string | null;
  score?: number | null;
  match_score?: number | null;
  confirmed?: boolean;
  step?: number;
};

export type ResumeAnalysisDoc = {
  id?: number;
  name?: string;
  step?: number;
  text?: string;
  ai_available?: boolean;
  profile?: Record<string, string | string[] | number | boolean | null>;
  ats?: {
    score: number | null;
    confidence?: string;
    breakdown?: { label: string; points: number; weight: number }[];
    passed?: string[];
    warnings?: string[];
    critical?: string[];
    recommendations?: string[];
    issues?: {
      severity: string;
      section: string;
      problem: string;
      original: string;
      explanation: string;
      fix: string;
    }[];
  };
  match?: { score: number | null };
  quality?: {
    section: string;
    observation: string;
    original: string;
    question: string;
  }[];
  explanation?: string;
  feedback?: string[];
};

export function MyResumesTabView({
  versions,
  selectedId,
  onSelectId,
  doc,
  uploadProgress,
  onUploadFile,
  onDelete,
  onBackOverview,
  onRunAnalysis,
  analyzing,
  stageLabel,
}: {
  versions: ResumeVersionItem[];
  selectedId: number;
  onSelectId: (id: number) => void;
  doc?: ResumeAnalysisDoc;
  uploadProgress: number | null;
  onUploadFile: (file?: File) => void;
  onDelete: (id: number) => void;
  onBackOverview: () => void;
  onRunAnalysis: () => void;
  analyzing: boolean;
  stageLabel: string;
}) {
  const [subTab, setSubTab] = useState<
    "summary" | "strengths" | "improve" | "recommendations"
  >("summary");
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onEsc);
    };
  }, []);

  const current = versions.find((v) => v.id === selectedId);
  const score = doc?.ats?.score ?? current?.score ?? null;
  const pct = score != null ? Math.max(0, Math.min(100, Math.round(score))) : 0;
  const breakdown = doc?.ats?.breakdown || [];
  const profile = doc?.profile || {};

  const fullName = String(profile.full_name || "—");
  const email = String(profile.email || "—");
  const phone = String(profile.phone || "—");
  const locationText = String(profile.location || "—");
  const linkedin = String(profile.linkedin || "—");
  const github = String(profile.github || "—");
  const portfolio = String(profile.portfolio || "—");
  const yearsExp =
    profile.years_experience != null && profile.years_experience !== ""
      ? `${profile.years_experience} yrs`
      : "—";
  const jobTitles = Array.isArray(profile.job_titles)
    ? profile.job_titles.filter(Boolean)
    : [];
  const education = Array.isArray(profile.education)
    ? profile.education.filter(Boolean)
    : [];
  const skills = Array.isArray(profile.technical_skills)
    ? profile.technical_skills.filter(Boolean)
    : [];
  const summaryLines = Array.isArray(profile.summary)
    ? profile.summary.filter(Boolean)
    : [];

  const criticalCount = doc?.ats?.critical?.length ?? 0;
  const warningCount = doc?.ats?.warnings?.length ?? 0;
  const passedList = doc?.ats?.passed || [];
  const recList = doc?.ats?.recommendations || [];

  const confidenceBadge =
    score == null
      ? "Not Analyzed"
      : score >= 85
        ? "Excellent"
        : score >= 65
          ? "Good"
          : "Needs Review";

  const insights = passedList.length
    ? passedList.slice(0, 4)
    : [
        "Upload a resume to run deterministic ATS checks",
        "AI interview starts work without waiting for ATS",
      ];

  const qualityChecks = [
    {
      label: "ATS Compatibility",
      ok: score != null && criticalCount === 0,
      status: score == null ? "Pending" : criticalCount === 0 ? "Passed" : "Review",
    },
    {
      label: "Content Quality",
      ok: (doc?.quality?.length ?? 0) >= 0 && doc?.text != null,
      status: doc?.text ? "Reviewed" : "Pending",
    },
    {
      label: "Skills Match",
      ok: skills.length > 0,
      status: skills.length > 0 ? "Passed" : "Pending",
    },
    {
      label: "Format & Structure",
      ok: score != null && warningCount <= 1,
      status: score == null ? "Pending" : warningCount <= 1 ? "Passed" : "Review",
    },
  ];

  return (
    <div className="space-y-5">
      {/* Dashed Upload & Active Resume Bar */}
      <section className="relative z-20 rounded-2xl border border-violet-500/25 bg-[#10142f]/85 p-5 shadow-lg space-y-4">
        <label
          className="relative block cursor-pointer rounded-2xl border border-dashed border-violet-400/50 bg-[#151a3c]/60 p-6 text-center transition hover:border-violet-400 hover:bg-[#191f47]/70"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            onUploadFile(e.dataTransfer.files[0]);
          }}
        >
          <UploadCloud className="mx-auto mb-2 h-8 w-8 text-sky-400" />
          <div className="text-sm font-semibold text-white">
            {current
              ? "Replace with a new version"
              : "Upload or drop your resume"}{" "}
            <span className="font-normal text-slate-300">
              • PDF or DOCX up to 10 MB
            </span>
          </div>
          {uploadProgress != null && (
            <div className="mx-auto mt-3 max-w-xs space-y-1">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full bg-gradient-to-r from-violet-500 to-sky-400 transition-all"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
              <p className="text-[11px] text-violet-200">
                Uploading… {uploadProgress}%
              </p>
            </div>
          )}
          <input
            type="file"
            accept=".pdf,.docx"
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            onChange={(e) => {
              onUploadFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>

        {/* Active file selector row (custom sleek dropdown) */}
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-[#0b0f26]/80 px-3.5 py-2.5">
          <div className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-rose-500/20 text-rose-400">
            <FileText className="h-4 w-4" />
          </div>

          <div ref={menuRef} className="relative min-w-[200px] flex-1">
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
              className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-left text-xs font-medium text-white transition hover:bg-white/5 sm:text-sm"
            >
              <span className="truncate">
                {current ? `#${current.id} · ${current.name}` : "No resume selected"}
              </span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                  menuOpen ? "rotate-180 text-violet-300" : ""
                }`}
              />
            </button>

            {menuOpen && (
              <div
                role="listbox"
                aria-label="Resume version"
                className="absolute left-0 right-0 top-[calc(100%+8px)] z-50 max-h-64 overflow-auto rounded-xl border border-violet-500/30 bg-[#0e122c]/95 p-1.5 shadow-[0_18px_48px_rgba(0,0,0,0.65)] backdrop-blur-xl"
              >
                <button
                  type="button"
                  role="option"
                  aria-selected={selectedId === 0}
                  onClick={() => {
                    onSelectId(0);
                    setMenuOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition ${
                    selectedId === 0
                      ? "bg-violet-600/25 text-white"
                      : "text-slate-300 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <span>No resume selected</span>
                  {selectedId === 0 && <Check className="h-3.5 w-3.5 text-violet-300" />}
                </button>
                {versions.map((v) => {
                  const active = v.id === selectedId;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => {
                        onSelectId(v.id);
                        setMenuOpen(false);
                      }}
                      className={`mt-0.5 flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition ${
                        active
                          ? "bg-violet-600/30 font-semibold text-white ring-1 ring-violet-400/30"
                          : "text-slate-200 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      <span className="truncate">
                        #{v.id} · {v.name}
                      </span>
                      {active && (
                        <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {selectedId > 0 && (
            <button
              type="button"
              aria-label="Delete version"
              onClick={() => onDelete(selectedId)}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-500/15 hover:text-rose-400"
              title="Delete resume"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}

          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            {selectedId > 0 && (
              <>
                <Link
                  href={`/my-resumes/${selectedId}/optimize`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-violet-400/35 bg-violet-500/15 px-3.5 py-2 text-xs font-semibold text-violet-200 transition hover:bg-violet-500/25"
                >
                  <Sparkles className="h-3.5 w-3.5" /> Optimize for ATS
                </Link>
                <Link
                  href={`/ai-interview/setup?resumeId=${selectedId}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-3.5 py-2 text-xs font-semibold text-white shadow-[0_0_20px_rgba(124,58,237,0.45)] transition hover:brightness-110"
                >
                  Use for Interview
                </Link>
              </>
            )}
            <Link
              href="/my-resumes/create"
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
            >
              <Sparkles className="h-3.5 w-3.5" /> Create with AI
            </Link>
            <Link
              href="/my-resumes"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/10"
            >
              <FileText className="h-3.5 w-3.5" /> All Resumes
            </Link>
          </div>
        </div>
      </section>

      {selectedId > 0 && (
        <>
          {/* Row 1: Parsing Confidence & Skills Overview */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Parsing Confidence */}
            <section className="min-w-0 overflow-hidden lg:col-span-7 rounded-2xl border border-violet-500/20 bg-[#10142f]/85 p-5 shadow-lg space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-bold text-white md:text-base">
                  <BarChart3 className="h-4 w-4 text-violet-400" />
                  Parsing Confidence
                </h2>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold ${
                    score != null && score >= 85
                      ? "bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-400/30"
                      : score != null
                        ? "bg-violet-500/15 text-violet-300 ring-1 ring-violet-400/30"
                        : "bg-white/5 text-slate-300 ring-1 ring-white/10"
                  }`}
                >
                  ✓ {confidenceBadge}
                </span>
              </div>

              <div className="flex flex-col items-center gap-6 sm:flex-row">
                <div className="flex shrink-0 flex-col items-center gap-2">
                  <div
                    className="grid h-36 w-36 place-items-center rounded-full p-2.5 shadow-[0_0_30px_rgba(139,92,246,0.3)]"
                    style={{
                      background: `conic-gradient(#8b5cf6 ${pct}%, #38bdf8 ${pct}%, rgba(255,255,255,0.08) 0)`,
                    }}
                  >
                    <div className="grid h-full w-full place-items-center rounded-full bg-[#10142f]">
                      <span className="text-3xl font-extrabold text-white">
                        {score == null ? "—" : `${pct}%`}
                      </span>
                    </div>
                  </div>
                  <span className="text-xs text-slate-400">
                    {score == null ? "Run ATS check" : "Out of 100"}
                  </span>
                </div>

                <div className="flex-1 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                    <Lightbulb className="h-3.5 w-3.5" /> Key Insights
                  </div>
                  <ul className="space-y-2 text-xs text-slate-200">
                    {insights.map((item, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                  {score == null && (
                    <button
                      type="button"
                      disabled={analyzing}
                      onClick={onRunAnalysis}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {analyzing ? stageLabel || "Analyzing..." : "Run ATS Analysis"}
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2.5 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                {score == null
                  ? "Your resume is ready to use in an AI interview right now — ATS analysis is optional."
                  : criticalCount === 0
                    ? "Your resume is well structured and ready for interviews!"
                    : `Review ${criticalCount} critical item${criticalCount > 1 ? "s" : ""} in Optimize for ATS.`}
              </div>
            </section>

            {/* Skills Overview / ATS Breakdown */}
            <section className="min-w-0 overflow-hidden lg:col-span-5 rounded-2xl border border-violet-500/20 bg-[#10142f]/85 p-5 shadow-lg space-y-4">
              <h2 className="flex items-center gap-2 text-sm font-bold text-white md:text-base">
                <BarChart3 className="h-4 w-4 text-sky-400" />
                Skills Overview
              </h2>

              <div className="space-y-3.5">
                {breakdown.length > 0 ? (
                  breakdown.slice(0, 5).map((item) => {
                    const p = item.weight
                      ? Math.round((item.points / item.weight) * 100)
                      : 0;
                    return (
                      <div key={item.label} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-200">{item.label}</span>
                          <span className="font-mono font-semibold text-violet-300">
                            {p}%
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-violet-500 to-sky-400 transition-all duration-500"
                            style={{ width: `${Math.max(4, p)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-xs text-slate-400">
                    Run ATS Analysis to see deterministic section scores here.
                  </p>
                )}
              </div>
            </section>
          </div>

          {/* Row 2: Resume Analysis & Extracted Information */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Resume Analysis */}
            <section className="min-w-0 overflow-hidden lg:col-span-7 rounded-2xl border border-violet-500/20 bg-[#10142f]/85 p-5 shadow-lg space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-bold text-white md:text-base">
                  <FileText className="h-4 w-4 text-violet-400" />
                  Resume Analysis
                </h2>
                <Link
                  href={`/my-resumes/${selectedId}/optimize`}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-violet-200 hover:bg-white/10"
                >
                  View Original <ArrowRight className="h-3 w-3" />
                </Link>
              </div>

              <div className="inline-flex flex-wrap gap-1 rounded-xl border border-white/10 bg-white/[0.04] p-1 text-xs">
                {[
                  { id: "summary", label: "Summary" },
                  { id: "strengths", label: "Strengths" },
                  { id: "improve", label: "Areas to Improve" },
                  { id: "recommendations", label: "Recommendations" },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() =>
                      setSubTab(
                        t.id as
                          | "summary"
                          | "strengths"
                          | "improve"
                          | "recommendations",
                      )
                    }
                    className={`rounded-lg px-3 py-1.5 font-medium transition ${
                      subTab === t.id
                        ? "bg-gradient-to-r from-violet-600 to-indigo-500 text-white"
                        : "text-slate-300 hover:text-white"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {subTab === "summary" && (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-violet-300">
                      <Sparkles className="h-3.5 w-3.5" /> Overall Summary
                    </div>
                    <p className="text-xs leading-relaxed text-slate-300">
                      {summaryLines.length
                        ? summaryLines.join(" ")
                        : doc?.explanation ||
                          "Upload and analyze your resume to view a structured summary of your strengths, experience, and skills."}
                    </p>
                  </div>

                  <div className="grid gap-2.5 text-xs">
                    {[
                      {
                        icon: Briefcase,
                        label: "Experience",
                        value: yearsExp,
                        color: "text-rose-400",
                      },
                      {
                        icon: Briefcase,
                        label: "Current Role",
                        value: jobTitles[0] || current?.role || "—",
                        color: "text-sky-400",
                      },
                      {
                        icon: GraduationCap,
                        label: "Education",
                        value: education[0] || "—",
                        color: "text-violet-400",
                      },
                      {
                        icon: MapPin,
                        label: "Location",
                        value: locationText,
                        color: "text-amber-400",
                      },
                    ].map((row) => (
                      <div
                        key={row.label}
                        className="flex min-w-0 items-start justify-between gap-4 border-t border-white/5 pt-2.5"
                      >
                        <span className="inline-flex shrink-0 items-center gap-2 text-slate-400">
                          <row.icon className={`h-3.5 w-3.5 ${row.color}`} />
                          {row.label}
                        </span>
                        <span
                          title={row.value}
                          className="min-w-0 break-words text-right font-semibold text-white"
                        >
                          {row.value}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {subTab === "strengths" && (
                <ul className="space-y-2 text-xs text-slate-200">
                  {passedList.length ? (
                    passedList.map((s, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                        <span>{s}</span>
                      </li>
                    ))
                  ) : (
                    <li className="text-slate-400">
                      Run ATS Analysis to inspect verified strengths.
                    </li>
                  )}
                </ul>
              )}

              {subTab === "improve" && (
                <ul className="space-y-2 text-xs text-slate-200">
                  {[...(doc?.ats?.critical || []), ...(doc?.ats?.warnings || [])]
                    .length ? (
                    [
                      ...(doc?.ats?.critical || []),
                      ...(doc?.ats?.warnings || []),
                    ].map((s, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                        <span>{s}</span>
                      </li>
                    ))
                  ) : (
                    <li className="text-emerald-400">
                      No parsing issues flagged right now.
                    </li>
                  )}
                </ul>
              )}

              {subTab === "recommendations" && (
                <ul className="space-y-2 text-xs text-slate-200">
                  {recList.length || (doc?.feedback || []).length ? (
                    [...recList, ...(doc?.feedback || [])].map((s, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" />
                        <span>{s}</span>
                      </li>
                    ))
                  ) : (
                    <li className="text-slate-400">
                      No additional recommendations available yet.
                    </li>
                  )}
                </ul>
              )}
            </section>

            {/* Extracted Information */}
            <section className="min-w-0 overflow-hidden lg:col-span-5 rounded-2xl border border-violet-500/20 bg-[#10142f]/85 p-5 shadow-lg space-y-4">
              <h2 className="flex items-center gap-2 text-sm font-bold text-white md:text-base">
                <Database className="h-4 w-4 text-violet-400" />
                Extracted Information
              </h2>

              <dl className="divide-y divide-white/5 text-xs">
                {[
                  ["Full Name", fullName],
                  ["Email", email],
                  ["Phone", phone],
                  ["Location", locationText],
                  ["LinkedIn", linkedin],
                  ["GitHub", github],
                  ["Portfolio", portfolio],
                ].map(([label, val]) => (
                  <div
                    key={label}
                    className="grid grid-cols-3 gap-2 py-2.5 items-start"
                  >
                    <dt className="text-slate-400">{label}</dt>
                    <dd className="col-span-2 break-words font-medium text-white">
                      {val}
                    </dd>
                  </div>
                ))}
              </dl>

              {skills.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {skills.slice(0, 10).map((s) => (
                    <span
                      key={s}
                      className="rounded-full border border-violet-400/25 bg-violet-500/10 px-2.5 py-0.5 text-[11px] text-violet-200"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Row 3: Quality Checks */}
          <section className="rounded-2xl border border-violet-500/20 bg-[#10142f]/85 p-5 shadow-lg space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-bold text-white md:text-base">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                Quality Checks
              </h2>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-400">
                <ShieldCheck className="h-3.5 w-3.5" />
                {qualityChecks.every((c) => c.ok)
                  ? "All Checks Passed"
                  : "Review Recommended"}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {qualityChecks.map((c) => (
                <div
                  key={c.label}
                  className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#151a3c]/70 p-3.5"
                >
                  <div
                    className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${
                      c.ok
                        ? "bg-emerald-500/20 text-emerald-400"
                        : "bg-amber-500/20 text-amber-400"
                    }`}
                  >
                    {c.ok ? (
                      <CheckCircle2 className="h-4 w-4" />
                    ) : (
                      <AlertTriangle className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-white">
                      {c.label}
                    </div>
                    <div
                      className={`text-[11px] font-medium ${
                        c.ok ? "text-emerald-400" : "text-amber-300"
                      }`}
                    >
                      {c.status}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Bottom Navigation CTA Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={onBackOverview}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-medium text-slate-200 transition hover:bg-white/10"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Overview
            </button>

            <Link
              href={`/ai-interview/setup?resumeId=${selectedId}`}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-6 py-3 text-sm font-semibold text-white shadow-[0_0_28px_rgba(124,58,237,0.55)] transition hover:brightness-110"
            >
              <Play className="h-3.5 w-3.5 fill-white" /> Start AI Interview{" "}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
