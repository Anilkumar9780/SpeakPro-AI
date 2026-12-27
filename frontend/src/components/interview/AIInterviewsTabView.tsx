"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Code2,
  Download,
  FileText,
  Play,
  Sparkles,
  ThumbsUp,
  Trophy,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { API_BASE } from "@/lib/api";
import type { IncompleteSession, StudioAttempt } from "@/components/interview/StudioHeroAndOverview";
import type { ResumeVersionItem } from "@/components/interview/MyResumesTabView";

export function AIInterviewsTabView({
  runs,
  incomplete,
  versions,
}: {
  runs: StudioAttempt[];
  incomplete: IncompleteSession[];
  versions: ResumeVersionItem[];
}) {
  const [range, setRange] = useState<"7" | "30" | "all">("30");

  const filteredRuns = useMemo(() => {
    if (range === "all") return runs;
    const now = Date.now();
    const maxDays = Number(range);
    return runs.filter((r) => {
      if (!r.date) return true;
      const ts = Date.parse(r.date);
      return Number.isNaN(ts) || now - ts <= maxDays * 86400 * 1000;
    });
  }, [runs, range]);

  const scores = runs.flatMap((r) => (r.score == null ? [] : [r.score]));
  const avgScore = scores.length
    ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
    : null;
  const bestScore = scores.length ? Math.max(...scores) : null;
  const totalHours = (
    runs.reduce((a, r) => a + (r.seconds || 0), 0) / 3600
  ).toFixed(1);

  const chartData = filteredRuns.map((r) => ({
    date: r.date.slice(5, 10) || `#${r.id}`,
    score: r.score,
    role: r.role,
  }));

  // Real recent activity feed built strictly from actual records
  const activities = useMemo(() => {
    const items: {
      id: string;
      title: string;
      detail: string;
      tag: string;
      tone: "emerald" | "blue" | "violet";
      href: string;
    }[] = [];

    for (const r of runs.slice(-3).reverse()) {
      items.push({
        id: `done-${r.id}`,
        title: "Interview Completed",
        detail: `${r.role}${r.score != null ? ` • ${r.score}%` : ""}`,
        tag: r.date.slice(5, 10),
        tone: "emerald",
        href: `/ai-interview/result/${r.id}`,
      });
    }
    for (const v of versions.slice(0, 2)) {
      items.push({
        id: `cv-${v.id}`,
        title: "Resume Available",
        detail: v.name,
        tag: `#${v.id}`,
        tone: "blue",
        href: `/my-resumes/${v.id}/optimize`,
      });
    }
    for (const inc of incomplete.slice(0, 2)) {
      items.push({
        id: `inc-${inc.id}`,
        title: "Session Ready to Resume",
        detail: `${inc.target_role} • ${inc.difficulty}`,
        tag: inc.status.replace("_", " "),
        tone: "violet",
        href: `/ai-interview/device-check?id=${inc.id}`,
      });
    }
    return items.slice(0, 5);
  }, [runs, versions, incomplete]);

  return (
    <div className="space-y-5">
      {/* 4 KPI Stat Cards Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: "Total Interviews",
            value: String(runs.length),
            sub: `${incomplete.length} active/draft`,
            icon: Play,
            iconTone: "bg-violet-600 text-white shadow-[0_0_16px_rgba(124,58,237,0.45)]",
            border: "border-violet-500/25",
            stroke: "#a855f7",
            gradId: "aiIntPurple",
          },
          {
            label: "Average Score",
            value: avgScore == null ? "—" : `${avgScore}%`,
            sub: scores.length ? `${scores.length} scored sessions` : "Complete a session",
            icon: CheckCircle2,
            iconTone: "bg-emerald-500 text-white",
            border: "border-emerald-500/25",
            stroke: "#34d399",
            gradId: "aiIntGreen",
          },
          {
            label: "Practice Hours",
            value: `${totalHours} hrs`,
            sub: "Real speaking time",
            icon: Clock,
            iconTone: "bg-sky-500 text-white",
            border: "border-sky-500/25",
            stroke: "#38bdf8",
            gradId: "aiIntBlue",
          },
          {
            label: "Best Score",
            value: bestScore == null ? "—" : `${bestScore}%`,
            sub: bestScore == null ? "No score yet" : "Personal record",
            icon: Trophy,
            iconTone: "bg-amber-500/25 text-amber-300 ring-1 ring-amber-400/35",
            border: "border-violet-500/20",
            stroke: "#c084fc",
            gradId: "aiIntGold",
          },
        ].map((kpi) => (
          <article
            key={kpi.label}
            className={`relative overflow-hidden rounded-2xl border ${kpi.border} bg-[#10142f]/90 p-5 shadow-lg`}
          >
            <svg
              aria-hidden
              viewBox="0 0 180 60"
              className="pointer-events-none absolute bottom-0 right-0 h-16 w-36 opacity-45"
            >
              <defs>
                <linearGradient id={kpi.gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={kpi.stroke} stopOpacity="0.4" />
                  <stop offset="100%" stopColor={kpi.stroke} stopOpacity="0" />
                </linearGradient>
              </defs>
              <path
                d="M0 50 C 35 46, 55 24, 90 34 C 125 42, 145 16, 180 12 L 180 60 L 0 60 Z"
                fill={`url(#${kpi.gradId})`}
              />
              <path
                d="M0 50 C 35 46, 55 24, 90 34 C 125 42, 145 16, 180 12"
                fill="none"
                stroke={kpi.stroke}
                strokeWidth="2.2"
              />
            </svg>
            <div className="relative flex items-start gap-3.5">
              <div className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${kpi.iconTone}`}>
                <kpi.icon className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[11px] font-medium text-slate-300">
                  {kpi.label}
                </div>
                <div className="text-2xl font-extrabold text-white">
                  {kpi.value}
                </div>
                <div className="text-[11px] text-emerald-400">{kpi.sub}</div>
              </div>
            </div>
          </article>
        ))}
      </div>

      {/* 2-Column Row: Interview Performance Area Chart | Recent Activity */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-5 shadow-lg lg:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-bold text-white md:text-base">
              <BarChart3 className="h-4 w-4 text-violet-400" />
              Interview Performance
            </h2>
            <div className="flex items-center gap-2">
              <select
                value={range}
                onChange={(e) => setRange(e.target.value as "7" | "30" | "all")}
                className="rounded-xl border border-white/10 bg-[#0b0f26] px-3 py-1.5 text-xs text-slate-200 outline-none focus:border-violet-400"
              >
                <option value="7">Last 7 Days</option>
                <option value="30">Last 30 Days</option>
                <option value="all">All Time</option>
              </select>
              <Link
                href="/ai-interview/setup"
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-3.5 py-1.5 text-xs font-semibold text-white shadow-[0_0_16px_rgba(124,58,237,0.4)] hover:brightness-110"
              >
                <Sparkles className="h-3.5 w-3.5" /> New Interview
              </Link>
            </div>
          </div>

          {chartData.length < 2 ? (
            <div className="flex h-56 flex-col items-center justify-center gap-3 rounded-xl border border-white/10 bg-[#0b0f26]/60 text-center text-xs text-slate-400">
              <p>Complete at least 2 scored interviews to visualize your performance trend.</p>
              <Link
                href="/ai-interview/setup"
                className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
              >
                <Play className="h-3 w-3 fill-white" /> Start New Interview
              </Link>
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="perfAreaFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#a855f7" stopOpacity={0.45} />
                      <stop offset="100%" stopColor="#6366f1" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="date" stroke="#94a3b8" fontSize={11} />
                  <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0e122c",
                      borderColor: "rgba(139,92,246,0.4)",
                      borderRadius: "12px",
                      color: "#fff",
                      fontSize: "12px",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="score"
                    name="Score"
                    stroke="#a855f7"
                    strokeWidth={3}
                    fill="url(#perfAreaFill)"
                    dot={{ r: 4, fill: "#e9d5ff", stroke: "#8b5cf6", strokeWidth: 2 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Recent Activity Timeline */}
        <aside className="rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-5 shadow-lg lg:col-span-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-white md:text-base">
              Recent Activity
            </h2>
            <Link
              href="/ai-interview/history"
              className="inline-flex items-center gap-1 text-xs font-medium text-violet-300 hover:text-white"
            >
              View All <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {activities.length === 0 ? (
            <p className="text-xs text-slate-400">
              Start an interview or upload a resume to see real activity here.
            </p>
          ) : (
            <div className="space-y-3">
              {activities.map((a) => (
                <Link
                  key={a.id}
                  href={a.href}
                  className="flex items-start justify-between gap-3 rounded-xl border border-white/5 bg-white/[0.03] p-3 transition hover:border-violet-400/30 hover:bg-white/[0.06]"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <div
                      className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${
                        a.tone === "emerald"
                          ? "bg-emerald-500/20 text-emerald-400"
                          : a.tone === "blue"
                            ? "bg-sky-500/20 text-sky-400"
                            : "bg-violet-500/20 text-violet-300"
                      }`}
                    >
                      {a.tone === "emerald" ? (
                        <CheckCircle2 className="h-4 w-4" />
                      ) : a.tone === "blue" ? (
                        <FileText className="h-4 w-4" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-white">
                        {a.title}
                      </div>
                      <div className="truncate text-[11px] text-slate-400">
                        {a.detail}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 text-[10px] text-slate-500">
                    {a.tag}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </aside>
      </div>

      {/* Incomplete Sessions Strip (if any) */}
      {incomplete.length > 0 && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-500/25 bg-gradient-to-r from-violet-700/20 via-[#10142f] to-indigo-700/20 p-4">
          <div className="flex items-center gap-3 text-xs text-slate-200">
            <Clock className="h-5 w-5 text-violet-300" />
            <span>
              You have <strong>{incomplete.length}</strong> unfinished interview{incomplete.length > 1 ? "s" : ""} ready to resume.
            </span>
          </div>
          <Link
            href={`/ai-interview/device-check?id=${incomplete[0].id}`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-4 py-2 text-xs font-semibold text-white shadow-[0_0_18px_rgba(124,58,237,0.4)] hover:brightness-110"
          >
            <Play className="h-3 w-3 fill-white" /> Resume Latest
          </Link>
        </section>
      )}

      {/* Recent Completed Interviews */}
      <section className="rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-5 shadow-lg space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-sm font-bold text-white md:text-base">
            <Clock className="h-4 w-4 text-violet-400" />
            Recent Completed Interviews
          </h2>
          <Link
            href="/ai-interview/history"
            className="inline-flex items-center gap-1 text-xs font-medium text-violet-300 hover:text-white"
          >
            View All History <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {runs.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-6 text-center text-xs text-slate-400">
            No completed interviews yet. Click <strong>New Interview</strong> above to start your first session.
          </div>
        ) : (
          <div className="space-y-3">
            {runs
              .slice(-5)
              .reverse()
              .map((r) => {
                const pct = r.score != null ? Math.max(0, Math.min(100, Math.round(r.score))) : 0;
                const feedbackLabel =
                  r.score == null
                    ? "See Report"
                    : r.score >= 80
                      ? "Great Performance!"
                      : r.score >= 60
                        ? "Solid Progress"
                        : "Keep Practicing";

                return (
                  <article
                    key={r.id}
                    className="flex flex-col gap-4 rounded-xl border border-white/10 bg-[#151a3c]/70 p-4 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white">
                        <Code2 className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-white">
                          {r.type} • {r.role}
                        </div>
                        <div className="text-xs text-slate-400">
                          {r.level} • {r.date.slice(0, 10)}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-5 text-xs">
                      <div className="flex items-center gap-2.5">
                        <div
                          className="grid h-9 w-9 place-items-center rounded-full p-0.5"
                          style={{
                            background: `conic-gradient(#34d399 ${pct}%, rgba(255,255,255,0.12) 0)`,
                          }}
                        >
                          <div className="h-full w-full rounded-full bg-[#151a3c]" />
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-400">Score</div>
                          <div className="font-bold text-white">
                            {r.score == null ? "N/A" : `${pct}%`}
                          </div>
                        </div>
                      </div>

                      <div>
                        <div className="text-[10px] text-slate-400">Duration</div>
                        <div className="font-semibold text-white">
                          {Math.max(1, Math.round(r.seconds / 60))} min
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 text-emerald-300">
                        <ThumbsUp className="h-3.5 w-3.5" />
                        <span className="font-semibold">{feedbackLabel}</span>
                      </div>

                      <div className="flex items-center gap-2">
                        <Link
                          href={`/ai-interview/result/${r.id}`}
                          className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-3.5 py-2 font-semibold text-white shadow-[0_0_16px_rgba(124,58,237,0.35)] hover:brightness-110"
                        >
                          View Details <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                        <a
                          href={`${API_BASE}/api/v1/interviews/${r.id}/report.pdf`}
                          className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 font-semibold text-slate-200 hover:bg-white/10"
                        >
                          <Download className="h-3.5 w-3.5" /> PDF
                        </a>
                      </div>
                    </div>
                  </article>
                );
              })}
          </div>
        )}
      </section>
    </div>
  );
}
