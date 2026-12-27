"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  Info,
  Lightbulb,
  Loader2,
  Play,
  RefreshCw,
  Share2,
  Sparkles,
  Star,
  Target,
  ThumbsUp,
  Zap,
} from "lucide-react";
import { API_BASE, apiFetch } from "@/lib/api";

type Question = {
  id: number;
  section: string;
  question: string;
  answer: string;
  feedback: string;
  evidence?: string;
  technical_explanation?: string;
  missing_concepts: string[];
  inaccuracies?: string[];
  suggested_answer: string;
  study?: string[];
  score_estimate: number | null;
};

type ResponseData = {
  interview: {
    target_role: string;
    interview_type: string;
    difficulty: string;
    completed_at?: string | null;
    progress: {
      elapsed_seconds: number;
      core_questions_asked: number;
      total_core_questions: number;
    };
  };
  report: {
    overall_score: number | null;
    rubric: Record<string, number | null>;
    note: string;
    strengths: string[];
    weak_areas: string[];
    recommended_improvements: string[];
    questions: Question[];
    improvement_plan?: { day: number; topic: string; activity: string }[];
  };
};

const BAR_COLORS = [
  "from-violet-500 to-indigo-400",
  "from-sky-500 to-cyan-400",
  "from-emerald-500 to-teal-400",
  "from-amber-500 to-orange-400",
  "from-fuchsia-500 to-pink-400",
];

export default function InterviewResultPage() {
  const { id } = useParams<{ id: string }>();
  const base = `/api/v1/interviews/${id}`;
  const [data, setData] = useState<ResponseData | null>(null);
  const [tab, setTab] = useState<"analysis" | "strengths" | "improve" | "tips">("analysis");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    apiFetch<ResponseData>(`${base}/report`)
      .then(setData)
      .catch((e) => setError(String(e)));
  }, [base]);

  async function retry(question?: number, similar = false) {
    setRetrying(true);
    setError("");
    try {
      const next = await apiFetch<{ id: number }>(
        `${base}/retry${question ? `?question=${question}&similar=${similar}` : ""}`,
        { method: "POST" },
      );
      location.assign(`/ai-interview/device-check?id=${next.id}`);
    } catch (e) {
      setError(String(e));
      setRetrying(false);
    }
  }

  async function share() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setNotice("Results link copied to clipboard.");
    } catch {
      setNotice("Copy the URL from your browser address bar to share.");
    }
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-5xl p-6">
        <div
          role="status"
          className="flex items-center justify-center gap-2 rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-12 text-sm text-slate-300"
        >
          {error ? (
            <span className="text-rose-400">{error}</span>
          ) : (
            <>
              <Loader2 className="h-4 w-4 animate-spin text-violet-400" />
              Preparing your practice assessment…
            </>
          )}
        </div>
      </div>
    );
  }

  const { interview: iv, report: rep } = data;
  const answeredCount = (rep.questions || []).filter(
    (q) => (q.answer || "").trim().length > 0,
  ).length;
  const notAssessedYet =
    rep.overall_score == null && answeredCount === 0;

  const scorePct =
    rep.overall_score != null
      ? Math.max(0, Math.min(100, Math.round(rep.overall_score)))
      : 0;
  const arcR = 70;
  const arcC = Math.PI * arcR;
  const arcOffset = arcC * (1 - scorePct / 100);

  const assessedCriteria = Object.entries(rep.rubric || {})
    .filter(([, v]) => v != null)
    .map(([key, value]) => ({
      label: key.replaceAll("_", " "),
      value: Math.round(Number(value)),
    }));

  const elapsedMin = Math.floor(iv.progress.elapsed_seconds / 60);
  const elapsedSec = iv.progress.elapsed_seconds % 60;

  return (
    <main className="mx-auto max-w-7xl space-y-5 p-4 md:p-6">
      {/* Hero Banner */}
      <header className="relative overflow-hidden rounded-3xl border border-violet-500/25 bg-[#0c1029] p-6 shadow-2xl">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-16 -left-12 h-56 w-56 rounded-full bg-violet-600/25 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute right-0 top-0 h-full w-1/2 bg-gradient-to-l from-indigo-900/35 to-transparent"
        />
        <div className="pointer-events-none absolute inset-0 hidden lg:block">
          <img
            src="/interview-hero-robot.jpg"
            alt=""
            className="h-full w-full object-cover object-right opacity-85"
            style={{
              maskImage:
                "linear-gradient(to left, rgba(0,0,0,1) 36%, rgba(0,0,0,0.4) 54%, rgba(0,0,0,0) 68%)",
              WebkitMaskImage:
                "linear-gradient(to left, rgba(0,0,0,1) 36%, rgba(0,0,0,0.4) 54%, rgba(0,0,0,0) 68%)",
            }}
          />
        </div>

        <div className="relative z-10 max-w-2xl space-y-4">
          <Link
            href="/ai-interview?tab=3"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-300 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to AI Interviews
          </Link>

          <div className="flex items-center gap-3">
            <div
              className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${
                notAssessedYet
                  ? "bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/40"
                  : "bg-emerald-500 text-white shadow-[0_0_20px_rgba(16,185,129,0.45)]"
              }`}
            >
              {notAssessedYet ? (
                <Info className="h-5 w-5" />
              ) : (
                <CheckCircle2 className="h-5 w-5" />
              )}
            </div>
            <div>
              <h2
                className={`text-sm font-bold ${
                  notAssessedYet ? "text-amber-300" : "text-emerald-300"
                }`}
              >
                {notAssessedYet ? "Not Assessed Yet" : "Interview Completed"}
              </h2>
              <p className="text-xs text-slate-300">
                {notAssessedYet
                  ? "Zero recorded answers — complete a turn to generate a real assessment."
                  : "Your AI practice interview has been evaluated."}
              </p>
            </div>
          </div>

          <h1 className="text-2xl font-extrabold tracking-tight text-white md:text-4xl">
            {iv.target_role}
          </h1>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-200">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1">
              <Briefcase className="h-3.5 w-3.5 text-violet-300" />
              {iv.interview_type}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1">
              <BarChart3 className="h-3.5 w-3.5 text-sky-300" />
              {iv.difficulty}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1">
              <Clock className="h-3.5 w-3.5 text-emerald-300" />
              {elapsedMin}m {elapsedSec}s
            </span>
            <span className="rounded-full border border-violet-400/30 bg-violet-500/15 px-3 py-1 font-semibold text-violet-200">
              {iv.progress.core_questions_asked} / {iv.progress.total_core_questions} Questions
            </span>
          </div>
        </div>
      </header>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-300">
          {notice}
        </div>
      )}

      {/* Honest Empty State when zero recorded answers */}
      {notAssessedYet ? (
        <section className="rounded-2xl border border-amber-500/30 bg-[#10142f]/90 p-8 text-center shadow-xl space-y-5">
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/30">
            <Info className="h-8 w-8" />
          </div>
          <div className="space-y-2 max-w-lg mx-auto">
            <h2 className="text-xl font-bold text-white">
              Not Assessed Yet
            </h2>
            <p className="text-sm leading-relaxed text-slate-300">
              No candidate answers were recorded during this interview, so we have not displayed any score, accuracy, or ranking metrics. Retry the interview and answer at least one question to receive your real AI evaluation.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              disabled={retrying}
              onClick={() => void retry()}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-6 py-3 text-sm font-semibold text-white shadow-[0_0_24px_rgba(124,58,237,0.5)] hover:brightness-110 disabled:opacity-50"
            >
              <Play className="h-4 w-4 fill-white" />
              {retrying ? "Starting..." : "Retry Interview"}
            </button>
            <Link
              href="/ai-interview/setup"
              className="rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold text-slate-200 hover:bg-white/10"
            >
              Start New Interview
            </Link>
            <Link
              href="/ai-interview/history"
              className="rounded-xl px-4 py-3 text-sm font-medium text-violet-300 hover:underline"
            >
              Back to History
            </Link>
          </div>
        </section>
      ) : (
        <>
          {/* 3-Column Analytics Row */}
          <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left: Mint Arc Score Gauge */}
            <div className="flex flex-col justify-between rounded-2xl border border-emerald-500/20 bg-gradient-to-b from-[#0d1f2d] to-[#0f132b] p-5 shadow-xl lg:col-span-3">
              <div className="flex flex-col items-center text-center">
                <svg viewBox="0 0 180 105" className="w-44">
                  <defs>
                    <linearGradient id="resultMintArc" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#10b981" />
                      <stop offset="100%" stopColor="#34d399" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M 20 92 A 70 70 0 0 1 160 92"
                    fill="none"
                    stroke="rgba(255,255,255,0.12)"
                    strokeWidth="12"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 20 92 A 70 70 0 0 1 160 92"
                    fill="none"
                    stroke="url(#resultMintArc)"
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeDasharray={arcC}
                    strokeDashoffset={arcOffset}
                  />
                  <text
                    x="90"
                    y="80"
                    textAnchor="middle"
                    className="fill-white text-4xl font-extrabold"
                  >
                    {rep.overall_score == null ? "—" : `${scorePct}%`}
                  </text>
                </svg>
                <div className="text-xs text-slate-300">Practice Score</div>
                <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-3 py-1 text-[11px] font-semibold text-emerald-300 ring-1 ring-emerald-400/30">
                  ✓{" "}
                  {rep.overall_score == null
                    ? "Partial"
                    : scorePct >= 80
                      ? "Excellent"
                      : scorePct >= 60
                        ? "Good"
                        : "Keep Practicing"}
                </span>
              </div>

              <a
                href={`${API_BASE}${base}/report.pdf`}
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-4 py-2.5 text-xs font-semibold text-white shadow-[0_0_20px_rgba(124,58,237,0.45)] hover:brightness-110"
              >
                <Download className="h-4 w-4" /> Download Report
              </a>
            </div>

            {/* Center: Performance Overview */}
            <div className="rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-5 shadow-xl lg:col-span-6 space-y-4">
              <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                <BarChart3 className="h-4 w-4 text-violet-400" /> Performance Overview
              </h3>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-white/10 bg-[#151a3c]/70 p-3">
                  <Star className="mb-1 h-4 w-4 text-amber-400" />
                  <div className="text-[10px] text-slate-400">Overall</div>
                  <div className="text-lg font-extrabold text-white">
                    {rep.overall_score == null ? "—" : `${scorePct}%`}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#151a3c]/70 p-3">
                  <Target className="mb-1 h-4 w-4 text-emerald-400" />
                  <div className="text-[10px] text-slate-400">Answered</div>
                  <div className="text-lg font-extrabold text-white">
                    {answeredCount}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#151a3c]/70 p-3">
                  <Clock className="mb-1 h-4 w-4 text-sky-400" />
                  <div className="text-[10px] text-slate-400">Time Taken</div>
                  <div className="text-lg font-extrabold text-white">
                    {elapsedMin}m {elapsedSec}s
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#151a3c]/70 p-3">
                  <Sparkles className="mb-1 h-4 w-4 text-violet-400" />
                  <div className="text-[10px] text-slate-400">Criteria</div>
                  <div className="text-lg font-extrabold text-white">
                    {assessedCriteria.length}
                  </div>
                </div>
              </div>

              <p className="rounded-xl border border-white/10 bg-[#0b0f26]/65 p-3 text-xs leading-relaxed text-slate-300">
                {rep.note}
              </p>
            </div>

            {/* Right: Quick Actions */}
            <div className="flex flex-col justify-between gap-3 rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-5 shadow-xl lg:col-span-3">
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-white">
                <Zap className="h-4 w-4 text-amber-400" /> Quick Actions
              </h3>

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={retrying}
                  onClick={() => void retry()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-4 py-2.5 text-xs font-semibold text-white shadow-[0_0_20px_rgba(124,58,237,0.45)] hover:brightness-110 disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5 fill-white" /> Retry Interview
                </button>
                <Link
                  href="/ai-interview?tab=4"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
                >
                  <BarChart3 className="h-3.5 w-3.5" /> Compare Attempts
                </Link>
                <button
                  type="button"
                  onClick={() => void share()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
                >
                  <Share2 className="h-3.5 w-3.5" /> Share Results
                </button>
              </div>
            </div>
          </section>

          {/* 4 Sub-Tabs */}
          <div className="inline-flex flex-wrap gap-1.5 rounded-2xl border border-white/10 bg-[#10142f]/85 p-1.5">
            {[
              { id: "analysis", label: "Detailed Analysis", Icon: BarChart3 },
              { id: "strengths", label: "Strengths", Icon: ThumbsUp },
              { id: "improve", label: "Improvement Areas", Icon: Target },
              { id: "tips", label: "Tips & Questions", Icon: Lightbulb },
            ].map(({ id: tid, label, Icon }) => (
              <button
                key={tid}
                type="button"
                onClick={() =>
                  setTab(tid as "analysis" | "strengths" | "improve" | "tips")
                }
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                  tab === tid
                    ? "bg-gradient-to-r from-violet-600 to-indigo-500 text-white shadow-[0_0_20px_rgba(124,58,237,0.45)]"
                    : "text-slate-300 hover:bg-white/5 hover:text-white"
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {label}
              </button>
            ))}
          </div>

          {/* TAB 1: Detailed Analysis */}
          {tab === "analysis" && (
            <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-5 shadow-lg lg:col-span-6 space-y-4">
                <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                  <Sparkles className="h-4 w-4 text-violet-400" /> AI Analysis Summary
                </h3>
                <div className="flex items-start gap-4">
                  <img
                    src="/interview-hero-robot.jpg"
                    alt="AI Coach"
                    className="hidden h-24 w-24 shrink-0 rounded-2xl border border-violet-500/20 object-cover object-[76%_center] sm:block"
                  />
                  <div className="space-y-3 text-xs leading-relaxed text-slate-300">
                    <p>{rep.note}</p>
                    <button
                      type="button"
                      onClick={() => setTab("improve")}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-violet-400/35 bg-violet-500/15 px-3.5 py-2 font-semibold text-violet-200 hover:bg-violet-500/25"
                    >
                      View Improvement Areas <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-5 shadow-lg lg:col-span-6 space-y-4">
                <h3 className="text-sm font-bold text-white">
                  Detailed Skill Breakdown
                </h3>
                {assessedCriteria.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    No rubric criteria assessed yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {assessedCriteria.map((c, idx) => (
                      <div key={c.label} className="space-y-1">
                        <div className="flex items-center justify-between text-xs capitalize">
                          <span className="text-slate-200">{c.label}</span>
                          <span className="font-mono font-bold text-white">
                            {c.value}%
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                          <div
                            className={`h-full rounded-full bg-gradient-to-r ${
                              BAR_COLORS[idx % BAR_COLORS.length]
                            }`}
                            style={{ width: `${Math.max(4, c.value)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* TAB 2: Strengths */}
          {tab === "strengths" && (
            <section className="rounded-2xl border border-emerald-500/20 bg-[#10142f]/90 p-5 shadow-lg space-y-3">
              <h3 className="text-sm font-bold text-white">Strengths</h3>
              {rep.strengths?.length ? (
                <ul className="space-y-2 text-xs text-slate-200">
                  {rep.strengths.map((s, i) => (
                    <li key={i} className="flex items-start gap-2.5 rounded-xl bg-emerald-500/10 p-3">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-400">No strengths assessed yet.</p>
              )}
            </section>
          )}

          {/* TAB 3: Improvement Areas */}
          {tab === "improve" && (
            <section className="rounded-2xl border border-amber-500/20 bg-[#10142f]/90 p-5 shadow-lg space-y-3">
              <h3 className="text-sm font-bold text-white">Areas to Improve</h3>
              {[...(rep.weak_areas || []), ...(rep.recommended_improvements || [])].length ? (
                <ul className="space-y-2 text-xs text-slate-200">
                  {[...(rep.weak_areas || []), ...(rep.recommended_improvements || [])].map(
                    (w, i) => (
                      <li key={i} className="flex items-start gap-2.5 rounded-xl bg-amber-500/10 p-3">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                        <span>{w}</span>
                      </li>
                    ),
                  )}
                </ul>
              ) : (
                <p className="text-xs text-slate-400">No specific gaps flagged.</p>
              )}
            </section>
          )}

          {/* TAB 4: Tips, Question Breakdown & 7-Day Plan */}
          {tab === "tips" && (
            <div className="space-y-4">
              {rep.questions.map((q, n) => (
                <details
                  key={q.id}
                  className="group rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-4 text-xs shadow-lg"
                >
                  <summary className="flex cursor-pointer items-center justify-between gap-3 font-semibold text-white list-none">
                    <span>
                      {n + 1}. {q.question}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="rounded-full bg-violet-500/20 px-2.5 py-0.5 text-[11px] text-violet-200">
                        {q.score_estimate ?? "N/A"}
                      </span>
                      <ChevronDown className="h-4 w-4 text-slate-400 transition group-open:rotate-180" />
                    </div>
                  </summary>
                  <div className="mt-4 space-y-3 border-t border-white/10 pt-3 text-slate-300">
                    <div>
                      <strong className="block text-slate-100">Your Answer</strong>
                      <p>{q.answer || "No answer recorded"}</p>
                    </div>
                    {q.feedback && (
                      <div>
                        <strong className="block text-slate-100">Review</strong>
                        <p>{q.feedback}</p>
                      </div>
                    )}
                    {q.missing_concepts?.length > 0 && (
                      <div>
                        <strong className="block text-amber-300">Missing Concepts</strong>
                        <p>{q.missing_concepts.join(", ")}</p>
                      </div>
                    )}
                    {q.suggested_answer && (
                      <div>
                        <strong className="block text-emerald-300">Example Response</strong>
                        <p>{q.suggested_answer}</p>
                      </div>
                    )}
                    <div className="flex flex-wrap gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => void retry(q.id)}
                        className="inline-flex items-center gap-1 font-semibold text-violet-300 hover:underline"
                      >
                        <RefreshCw className="h-3 w-3" /> Retry this question
                      </button>
                      <button
                        type="button"
                        onClick={() => void retry(q.id, true)}
                        className="font-semibold text-sky-300 hover:underline"
                      >
                        Practice similar question
                      </button>
                    </div>
                  </div>
                </details>
              ))}

              {rep.improvement_plan && rep.improvement_plan.length > 0 && (
                <section className="rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-5 space-y-3">
                  <h3 className="text-sm font-bold text-white">7-Day Practice Plan</h3>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {rep.improvement_plan.map((d) => (
                      <div key={d.day} className="rounded-xl border border-white/10 bg-[#0b0f26]/70 p-3 text-xs">
                        <div className="font-bold text-violet-300">
                          Day {d.day} • {d.topic}
                        </div>
                        <p className="mt-1 text-slate-300">{d.activity}</p>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </>
      )}
    </main>
  );
}
