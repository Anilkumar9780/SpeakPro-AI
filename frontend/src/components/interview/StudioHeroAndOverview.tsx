"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronRight,
  Clock,
  Code2,
  FileText,
  Play,
  Star,
} from "lucide-react";

export type StudioAttempt = {
  id: number;
  role: string;
  date: string;
  type: string;
  level: string;
  seconds: number;
  score: number | null;
  weak: string[];
  strong: string[];
  practice: string[];
  completed: number;
  resume?: number;
};

export type IncompleteSession = {
  id: number;
  target_role: string;
  interview_type: string;
  difficulty: string;
  duration_minutes: number;
  status: string;
};

const TABS = [
  { label: "Overview", isNew: false },
  { label: "My Resumes", isNew: false },
  { label: "Job Match AI", isNew: false },
  { label: "AI Interviews", isNew: true },
  { label: "Performance", isNew: false },
];

export function StudioHero({
  tab,
  onSelectTab,
}: {
  tab: number;
  onSelectTab: (index: number) => void;
}) {
  return (
    <section className="relative overflow-hidden rounded-3xl border border-violet-500/25 bg-[#0c1029] shadow-[0_20px_60px_-15px_rgba(88,28,135,0.45)]">
      {/* Ambient neon gradients */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 -left-16 h-72 w-72 rounded-full bg-violet-600/25 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-96 rounded-full bg-indigo-600/20 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute right-0 top-0 h-full w-1/2 bg-gradient-to-l from-indigo-900/35 via-violet-900/20 to-transparent"
      />

      {/* Right-side AI robot illustration */}
      <div className="pointer-events-none absolute inset-0 hidden lg:block">
        <img
          src="/interview-hero-robot.jpg"
          alt="SpeakPro AI interview companion"
          className="h-full w-full object-cover object-right opacity-95"
          style={{
            maskImage:
              "linear-gradient(to left, rgba(0,0,0,1) 42%, rgba(0,0,0,0.45) 58%, rgba(0,0,0,0) 72%)",
            WebkitMaskImage:
              "linear-gradient(to left, rgba(0,0,0,1) 42%, rgba(0,0,0,0.45) 58%, rgba(0,0,0,0) 72%)",
          }}
        />
      </div>

      {/* Content */}
      <div className="relative z-10 flex flex-col justify-between gap-6 p-6 md:p-8 lg:max-w-[66%]">
        <div className="space-y-3">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/30 bg-violet-500/15 px-3 py-1 text-xs font-medium text-violet-200 backdrop-blur">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
            Your AI Interview Companion
          </span>

          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl md:text-[2.65rem] leading-tight">
            AI Interview{" "}
            <span className="bg-gradient-to-r from-violet-400 via-indigo-400 to-sky-400 bg-clip-text text-transparent">
              Studio
            </span>
          </h1>

          <p className="max-w-xl text-sm text-slate-300/90 md:text-[15px]">
            Practice, improve and build confidence with AI-powered interviews.
          </p>
        </div>

        {/* Integrated 5-tab pill navigation */}
        <nav
          aria-label="Studio"
          className="inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-2xl border border-white/10 bg-white/[0.06] p-1.5 backdrop-blur-md lg:w-fit"
        >
          {TABS.map((t, i) => {
            const active = tab === i;
            return (
              <button
                key={t.label}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectTab(i)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-all md:text-[13px] ${
                  active
                    ? "bg-gradient-to-r from-violet-600 to-indigo-500 text-white shadow-[0_0_24px_rgba(124,58,237,0.55)]"
                    : "text-slate-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                {active && <Play className="h-3 w-3 fill-white" />}
                <span>{t.label}</span>
                {t.isNew && (
                  <span className="rounded-md bg-violet-500/80 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">
                    New
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </section>
  );
}

export function StudioOverviewDashboard({
  runs,
  incomplete,
  scores,
  retry,
  onStartNew,
}: {
  runs: StudioAttempt[];
  incomplete: IncompleteSession[];
  scores: number[];
  retry: (id: number, weak?: boolean) => Promise<void>;
  onStartNew: () => void;
}) {
  const avg = scores.length
    ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
    : null;
  const firstIncomplete = incomplete[0];

  return (
    <div className="space-y-5">
      {/* 3 Glassmorphic Stat Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {/* Completed Interviews */}
        <article className="relative overflow-hidden rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-5 shadow-lg">
          <svg
            aria-hidden
            viewBox="0 0 220 70"
            className="pointer-events-none absolute bottom-0 right-0 h-20 w-44 opacity-50"
          >
            <defs>
              <linearGradient id="purpleWave" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d="M0 55 C 35 55, 50 38, 85 40 C 120 42, 130 20, 165 26 C 188 30, 200 12, 220 10 L 220 70 L 0 70 Z"
              fill="url(#purpleWave)"
            />
            <path
              d="M0 55 C 35 55, 50 38, 85 40 C 120 42, 130 20, 165 26 C 188 30, 200 12, 220 10"
              fill="none"
              stroke="#a855f7"
              strokeWidth="2.5"
            />
          </svg>
          <div className="relative flex items-start gap-4">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-violet-500/20 text-violet-300 ring-1 ring-violet-400/30">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-medium text-slate-300">
                Completed Interviews
              </p>
              <div className="text-3xl font-extrabold text-white">
                {runs.length}
              </div>
              <p className="text-[11px] font-semibold text-emerald-400">
                {runs.length > 0 ? "↑ Active progress" : "Start your first run"}
              </p>
            </div>
          </div>
        </article>

        {/* Average Practice Score */}
        <article className="relative overflow-hidden rounded-2xl border border-sky-500/20 bg-[#10142f]/90 p-5 shadow-lg">
          <svg
            aria-hidden
            viewBox="0 0 220 70"
            className="pointer-events-none absolute bottom-0 right-0 h-20 w-44 opacity-50"
          >
            <defs>
              <linearGradient id="blueWave" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.4" />
                <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d="M0 58 C 40 52, 65 44, 95 46 C 125 48, 145 32, 175 28 C 195 25, 208 14, 220 12 L 220 70 L 0 70 Z"
              fill="url(#blueWave)"
            />
            <path
              d="M0 58 C 40 52, 65 44, 95 46 C 125 48, 145 32, 175 28 C 195 25, 208 14, 220 12"
              fill="none"
              stroke="#38bdf8"
              strokeWidth="2.5"
            />
          </svg>
          <div className="relative flex items-start gap-4">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/30">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-medium text-slate-300">
                Average Practice Score
              </p>
              <div className="text-3xl font-extrabold text-white">
                {avg == null ? "—" : avg}
              </div>
              <p className="text-[11px] text-slate-400">
                {avg == null ? "Start practicing to see your score" : "Out of 100"}
              </p>
            </div>
          </div>
        </article>

        {/* Incomplete Sessions */}
        <article className="relative overflow-hidden rounded-2xl border border-violet-500/25 bg-[#10142f]/90 p-5 shadow-lg">
          <div
            aria-hidden
            className="pointer-events-none absolute -right-8 -bottom-10 h-32 w-32 rounded-full bg-violet-600/30 blur-2xl"
          />
          <div className="relative flex h-full items-start justify-between gap-3">
            <div className="flex items-start gap-4">
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-violet-500/20 text-violet-300 ring-1 ring-violet-400/30">
                <Clock className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-medium text-slate-300">
                  Incomplete Sessions
                </p>
                <div className="text-3xl font-extrabold text-white">
                  {incomplete.length}
                </div>
                <p className="text-[11px] text-slate-400">
                  {incomplete.length > 0
                    ? "Resume your session"
                    : "All caught up"}
                </p>
              </div>
            </div>

            {firstIncomplete ? (
              <Link
                href={`/ai-interview/device-check?id=${firstIncomplete.id}`}
                className="mt-auto inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-3.5 py-2 text-xs font-semibold text-white shadow-[0_0_20px_rgba(124,58,237,0.45)] transition hover:brightness-110"
              >
                Continue <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <button
                type="button"
                onClick={onStartNew}
                className="mt-auto inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-3.5 py-2 text-xs font-semibold text-white shadow-[0_0_20px_rgba(124,58,237,0.45)] transition hover:brightness-110"
              >
                Start New <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </article>
      </div>

      {/* Resume Incomplete Interviews */}
      <section className="rounded-2xl border border-violet-500/20 bg-[#10142f]/85 p-5 shadow-lg space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-sm font-bold text-white md:text-base">
            <FileText className="h-4 w-4 text-violet-400" />
            Resume Incomplete Interviews
          </h2>
          <Link
            href="/ai-interview/history"
            className="inline-flex items-center gap-1 text-xs font-medium text-violet-300 hover:text-white"
          >
            Manage all <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {incomplete.length === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <p className="text-xs text-slate-300">
              No unfinished interviews right now. Launch a tailored session anytime.
            </p>
            <button
              type="button"
              onClick={onStartNew}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-4 py-2 text-xs font-semibold text-white shadow-[0_0_20px_rgba(124,58,237,0.4)] hover:brightness-110"
            >
              <Play className="h-3 w-3 fill-white" /> Start New Interview{" "}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {incomplete.slice(0, 4).map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-3 rounded-xl border border-violet-500/20 bg-[#151a3c]/80 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-inner">
                    <Code2 className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    <div className="truncate text-sm font-bold text-white">
                      {item.target_role}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-300">
                      <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5">
                        {item.interview_type}
                      </span>
                      <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5">
                        {item.difficulty}
                      </span>
                      <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5">
                        {item.duration_minutes} min
                      </span>
                      <span className="rounded-full border border-violet-400/25 bg-violet-500/15 px-2.5 py-0.5 capitalize text-violet-200">
                        {item.status.replace("_", " ")}
                      </span>
                    </div>
                  </div>
                </div>

                <Link
                  href={`/ai-interview/device-check?id=${item.id}`}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-4 py-2.5 text-xs font-semibold text-white shadow-[0_0_24px_rgba(124,58,237,0.45)] transition hover:brightness-110"
                >
                  <Play className="h-3 w-3 fill-white" /> Resume Interview{" "}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recent Completed Interviews */}
      <section className="rounded-2xl border border-violet-500/20 bg-[#10142f]/85 p-5 shadow-lg space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-sm font-bold text-white md:text-base">
            <Clock className="h-4 w-4 text-violet-400" />
            Recent Completed Interviews
          </h2>
          <Link
            href="/ai-interview/history"
            className="inline-flex items-center gap-1 text-xs font-medium text-violet-300 hover:text-white"
          >
            View full history <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {runs.length === 0 ? (
          <p className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-xs text-slate-400">
            Complete an AI interview to view your score breakdown and detailed feedback here.
          </p>
        ) : (
          <div className="space-y-2.5">
            {runs
              .slice(-5)
              .reverse()
              .map((r) => (
                <div
                  key={r.id}
                  className="flex flex-col gap-3 rounded-xl border border-white/10 bg-[#151a3c]/65 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-emerald-500/20 text-emerald-400 ring-1 ring-emerald-400/30">
                      <CheckCircle2 className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-white">
                        {r.role} • {r.type}
                      </div>
                      <div className="text-xs text-slate-400">
                        {r.level} • {r.date.slice(0, 10)} • Score:{" "}
                        {r.score == null ? "N/A" : `${r.score}/100`}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void retry(r.id)}
                      className="rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/10"
                    >
                      Retry
                    </button>
                    <Link
                      href={`/ai-interview/result/${r.id}`}
                      className="rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-3.5 py-2 text-xs font-semibold text-white shadow-[0_0_16px_rgba(124,58,237,0.35)] transition hover:brightness-110"
                    >
                      View Report
                    </Link>
                    <ChevronRight className="hidden h-4 w-4 text-slate-500 sm:block" />
                  </div>
                </div>
              ))}
          </div>
        )}
      </section>
    </div>
  );
}
