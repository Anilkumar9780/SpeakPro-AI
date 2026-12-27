"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  Code2,
  Download,
  FileText,
  RefreshCw,
  Sparkles,
  Target,
  ThumbsUp,
  Trophy,
} from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { API_BASE } from "@/lib/api";

export type PerfAttempt = {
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
  competencies: string[];
  missed: string[];
  rubric: Record<string, number | null>;
};

export function PerformanceTabView({
  runs,
  retry,
}: {
  runs: PerfAttempt[];
  retry: (id: number, weak?: boolean) => Promise<void>;
}) {
  const [subTab, setSubTab] = useState<"history" | "mistakes" | "analytics">("history");
  const [typeFilter, setTypeFilter] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [levelFilter, setLevelFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("all");
  const [expandedId, setExpandedId] = useState<number | null>(runs.at(-1)?.id ?? null);
  const [compareOpen, setCompareOpen] = useState(false);

  const types = useMemo(() => Array.from(new Set(runs.map((r) => r.type).filter(Boolean))), [runs]);
  const roles = useMemo(() => Array.from(new Set(runs.map((r) => r.role).filter(Boolean))), [runs]);
  const levels = useMemo(() => Array.from(new Set(runs.map((r) => r.level).filter(Boolean))), [runs]);

  const filtered = useMemo(() => {
    const now = Date.now();
    const maxDays =
      dateFilter === "7" ? 7 : dateFilter === "30" ? 30 : dateFilter === "90" ? 90 : null;
    return runs.filter((r) => {
      if (typeFilter && r.type !== typeFilter) return false;
      if (roleFilter && r.role !== roleFilter) return false;
      if (levelFilter && r.level !== levelFilter) return false;
      if (maxDays && r.date) {
        const ts = Date.parse(r.date);
        if (!Number.isNaN(ts) && now - ts > maxDays * 86400 * 1000) return false;
      }
      return true;
    });
  }, [runs, typeFilter, roleFilter, levelFilter, dateFilter]);

  const scores = filtered.flatMap((r) => (r.score == null ? [] : [r.score]));
  const avgScore = scores.length
    ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
    : null;
  const bestScore = scores.length ? Math.max(...scores) : null;
  const totalHours = (
    filtered.reduce((a, r) => a + (r.seconds || 0), 0) / 3600
  ).toFixed(1);

  const series = filtered.map((r) => ({
    label: `#${r.id}`,
    score: r.score,
    technical: r.rubric?.technical_knowledge ?? null,
    communication: r.rubric?.communication_clarity ?? null,
  }));

  const recurring = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of filtered) {
      for (const item of [...(r.missed || []), ...(r.weak || [])]) {
        const key = item.trim();
        if (!key) continue;
        counts.set(key, (counts.get(key) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12);
  }, [filtered]);

  const exportCsv = () => {
    const header = [
      "ID",
      "Date",
      "Role",
      "Type",
      "Level",
      "Score",
      "Core Answers",
      "Duration (s)",
      "Strengths",
      "Areas to Improve",
    ];
    const rows = filtered.map((r) =>
      [
        r.id,
        r.date.slice(0, 10),
        `"${r.role.replaceAll('"', '""')}"`,
        `"${r.type.replaceAll('"', '""')}"`,
        r.level,
        r.score ?? "",
        r.completed,
        r.seconds,
        `"${(r.strong || []).join("; ").replaceAll('"', '""')}"`,
        `"${(r.weak || []).join("; ").replaceAll('"', '""')}"`,
      ].join(","),
    );
    const blob = new Blob([[header.join(","), ...rows].join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "speakpro-interview-performance.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-violet-600/20 text-violet-300 ring-1 ring-violet-400/30">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-xl font-extrabold text-white md:text-2xl">
              Performance &amp; Interview History
            </h2>
            <p className="text-xs text-slate-400 sm:text-sm">
              Track your interview performance, analyze mistakes, and see your overall progress.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCompareOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
              compareOpen
                ? "border-violet-400 bg-violet-600/30 text-white"
                : "border-white/15 bg-white/5 text-slate-200 hover:bg-white/10"
            }`}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" /> Compare Attempts
          </button>
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-violet-400/35 bg-violet-500/15 px-3.5 py-2 text-xs font-semibold text-violet-100 hover:bg-violet-500/25 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" /> Export Report
          </button>
        </div>
      </div>

      {/* 4 KPI Stat Cards with Glowing SVG Waves */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: "Total Interviews",
            value: String(filtered.length),
            sub: `${runs.length} all-time`,
            icon: Target,
            iconTone: "bg-violet-500/20 text-violet-300 ring-violet-400/30",
            border: "border-violet-500/25",
            stroke: "#a855f7",
            gradId: "perfPurple",
          },
          {
            label: "Average Score",
            value: avgScore == null ? "—" : `${avgScore}%`,
            sub: scores.length ? `From ${scores.length} scored` : "Awaiting scores",
            icon: Trophy,
            iconTone: "bg-sky-500/20 text-sky-300 ring-sky-400/30",
            border: "border-sky-500/25",
            stroke: "#38bdf8",
            gradId: "perfBlue",
          },
          {
            label: "Best Score",
            value: bestScore == null ? "—" : `${bestScore}%`,
            sub: bestScore == null ? "Complete a session" : "Personal best",
            icon: CheckCircle2,
            iconTone: "bg-emerald-500/20 text-emerald-300 ring-emerald-400/30",
            border: "border-emerald-500/25",
            stroke: "#34d399",
            gradId: "perfGreen",
          },
          {
            label: "Practice Hours",
            value: `${totalHours} hrs`,
            sub: "Recorded speaking",
            icon: Calendar,
            iconTone: "bg-amber-500/20 text-amber-300 ring-amber-400/30",
            border: "border-amber-500/25",
            stroke: "#f59e0b",
            gradId: "perfAmber",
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
                d="M0 48 C 35 45, 55 25, 90 32 C 125 38, 145 14, 180 12 L 180 60 L 0 60 Z"
                fill={`url(#${kpi.gradId})`}
              />
              <path
                d="M0 48 C 35 45, 55 25, 90 32 C 125 38, 145 14, 180 12"
                fill="none"
                stroke={kpi.stroke}
                strokeWidth="2.2"
              />
            </svg>
            <div className="relative flex items-start gap-3.5">
              <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ring-1 ${kpi.iconTone}`}>
                <kpi.icon className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[11px] font-medium text-slate-300">
                  {kpi.label}
                </div>
                <div className="text-2xl font-extrabold text-white">
                  {kpi.value}
                </div>
                <div className="text-[11px] text-slate-400">{kpi.sub}</div>
              </div>
            </div>
          </article>
        ))}
      </div>

      {/* Filters + Generate New Interview CTA */}
      <section className="flex flex-wrap items-end gap-3 rounded-2xl border border-violet-500/20 bg-[#10142f]/85 p-4 shadow-lg">
        <label className="min-w-[140px] flex-1 space-y-1 text-[11px]">
          <span className="text-slate-400">Interview Type</span>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-[#0b0f26] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
          >
            <option value="">All Types</option>
            {types.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>

        <label className="min-w-[140px] flex-1 space-y-1 text-[11px]">
          <span className="text-slate-400">Role</span>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-[#0b0f26] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
          >
            <option value="">All Roles</option>
            {roles.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>

        <label className="min-w-[130px] flex-1 space-y-1 text-[11px]">
          <span className="text-slate-400">Level</span>
          <select
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-[#0b0f26] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
          >
            <option value="">All Levels</option>
            {levels.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </label>

        <label className="min-w-[130px] flex-1 space-y-1 text-[11px]">
          <span className="text-slate-400">Date Range</span>
          <select
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-[#0b0f26] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
          >
            <option value="all">All Time</option>
            <option value="7">Last 7 Days</option>
            <option value="30">Last 30 Days</option>
            <option value="90">Last 90 Days</option>
          </select>
        </label>

        <Link
          href="/ai-interview/setup"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-5 py-2.5 text-xs font-semibold text-white shadow-[0_0_22px_rgba(124,58,237,0.45)] transition hover:brightness-110"
        >
          <Sparkles className="h-3.5 w-3.5" /> Generate New Interview
        </Link>
      </section>

      {/* Compare Attempts Panel */}
      {compareOpen && (
        <section className="rounded-2xl border border-violet-500/25 bg-[#10142f]/90 p-5 shadow-lg space-y-3">
          <h3 className="text-sm font-bold text-white">Compare Recent Attempts</h3>
          {filtered.length < 2 ? (
            <p className="text-xs text-slate-400">
              Complete at least two matching interviews to compare attempts side by side.
            </p>
          ) : (
            <div className="overflow-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-slate-400">
                  <tr>
                    <th className="py-2 pr-4">Attempt</th>
                    <th className="py-2 pr-4">Date</th>
                    <th className="py-2 pr-4">Score</th>
                    <th className="py-2 pr-4">Answers</th>
                    <th className="py-2 pr-4">Duration</th>
                    <th className="py-2">Top Focus</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 text-slate-200">
                  {filtered.slice(-5).reverse().map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 pr-4 font-semibold text-white">
                        #{r.id} {r.role}
                      </td>
                      <td className="py-2.5 pr-4">{r.date.slice(0, 10)}</td>
                      <td className="py-2.5 pr-4 font-mono text-emerald-300">
                        {r.score == null ? "N/A" : `${r.score}%`}
                      </td>
                      <td className="py-2.5 pr-4">{r.completed}</td>
                      <td className="py-2.5 pr-4">{Math.round(r.seconds / 60)}m</td>
                      <td className="py-2.5 text-slate-400">
                        {r.weak?.[0] || r.strong?.[0] || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* 3 Sub-Tabs */}
      <div className="inline-flex flex-wrap gap-1.5 rounded-2xl border border-white/10 bg-[#10142f]/85 p-1.5">
        {[
          { id: "history", label: `Interview History (${filtered.length})`, Icon: FileText },
          { id: "mistakes", label: "Mistakes & Learning", Icon: Target },
          { id: "analytics", label: "Skill Analytics", Icon: BarChart3 },
        ].map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id as "history" | "mistakes" | "analytics")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              subTab === id
                ? "bg-gradient-to-r from-violet-600 to-indigo-500 text-white shadow-[0_0_20px_rgba(124,58,237,0.45)]"
                : "text-slate-300 hover:bg-white/5 hover:text-white"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: Expandable Interview History */}
      {subTab === "history" && (
        <div className="space-y-3">
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#10142f]/80 p-10 text-center text-sm text-slate-400">
              No completed interviews match these filters yet.
            </div>
          ) : (
            filtered
              .slice()
              .reverse()
              .map((r) => {
                const open = expandedId === r.id;
                const avgSec = r.completed > 0 ? Math.round(r.seconds / r.completed) : 0;
                return (
                  <article
                    key={r.id}
                    className="overflow-hidden rounded-2xl border border-violet-500/20 bg-[#10142f]/90 shadow-lg"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedId(open ? null : r.id)}
                      className="flex w-full flex-wrap items-center justify-between gap-4 p-4 text-left transition hover:bg-white/[0.03]"
                    >
                      <div className="flex min-w-0 items-center gap-3.5">
                        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white">
                          <Code2 className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="truncate text-sm font-bold text-white">
                            {r.role} • {r.type}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                            <span className="rounded-full bg-white/5 px-2.5 py-0.5 text-slate-200">
                              {r.level}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3 w-3" /> {r.date.slice(0, 10)}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3 w-3" /> {Math.max(1, Math.round(r.seconds / 60))} min
                            </span>
                            {r.resume && (
                              <span className="rounded-full bg-violet-500/15 px-2 py-0.5 text-violet-200">
                                Resume #{r.resume}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <div className="text-[10px] text-slate-400">Score</div>
                          <div className="text-lg font-extrabold text-emerald-300">
                            {r.score == null ? "N/A" : `${r.score}%`}
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-3 py-1 text-[11px] font-semibold text-emerald-300 ring-1 ring-emerald-400/25">
                          <CheckCircle2 className="h-3 w-3" /> Completed
                        </span>
                        <ChevronDown
                          className={`h-4 w-4 text-slate-400 transition-transform ${
                            open ? "rotate-180 text-violet-300" : ""
                          }`}
                        />
                      </div>
                    </button>

                    {open && (
                      <div className="flex flex-col gap-4 border-t border-white/10 bg-[#0b0f26]/65 p-4 lg:flex-row lg:items-center">
                        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                          <div className="rounded-xl border border-white/10 bg-[#10142f] p-3">
                            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> Core Answers
                            </div>
                            <div className="mt-1 text-sm font-bold text-white">
                              {r.completed}
                            </div>
                          </div>
                          <div className="rounded-xl border border-white/10 bg-[#10142f] p-3">
                            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                              <Clock className="h-3.5 w-3.5 text-sky-400" /> Avg Time / Answer
                            </div>
                            <div className="mt-1 text-sm font-bold text-white">
                              {avgSec > 0 ? `${avgSec}s` : "—"}
                            </div>
                          </div>
                          <div className="rounded-xl border border-white/10 bg-[#10142f] p-3">
                            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                              <ThumbsUp className="h-3.5 w-3.5 text-emerald-400" /> Strengths
                            </div>
                            <div className="mt-1 line-clamp-2 text-xs text-slate-200">
                              {r.strong?.length ? r.strong.join(", ") : "See report"}
                            </div>
                          </div>
                          <div className="rounded-xl border border-white/10 bg-[#10142f] p-3">
                            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                              <AlertTriangle className="h-3.5 w-3.5 text-amber-400" /> Areas to Improve
                            </div>
                            <div className="mt-1 line-clamp-2 text-xs text-slate-200">
                              {r.weak?.length ? r.weak.join(", ") : "None flagged"}
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-col gap-2 sm:flex-row lg:flex-col">
                          <button
                            type="button"
                            onClick={() => void retry(r.id)}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-4 py-2 text-xs font-semibold text-white shadow-[0_0_16px_rgba(124,58,237,0.35)] hover:brightness-110"
                          >
                            <RefreshCw className="h-3.5 w-3.5" /> Retry Interview
                          </button>
                          <a
                            href={`${API_BASE}/api/v1/interviews/${r.id}/report.pdf`}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
                          >
                            <Download className="h-3.5 w-3.5" /> Download PDF
                          </a>
                          <Link
                            href={`/ai-interview/result/${r.id}`}
                            className="text-center text-[11px] font-medium text-violet-300 hover:underline"
                          >
                            View Full Report
                          </Link>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })
          )}
        </div>
      )}

      {/* TAB 2: Mistakes & Learning */}
      {subTab === "mistakes" && (
        <section className="rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-5 shadow-lg space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-white">Recurring Mistakes &amp; Missed Concepts</h3>
              <p className="text-xs text-slate-400">
                Topics flagged most frequently across your completed interviews.
              </p>
            </div>
            {filtered.at(-1)?.weak?.length ? (
              <button
                type="button"
                onClick={() => void retry(filtered.at(-1)!.id, true)}
                className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
              >
                Practice Weak Topics
              </button>
            ) : null}
          </div>

          {recurring.length === 0 ? (
            <p className="text-xs text-slate-400">
              No recurring weak areas detected yet. Complete more interviews to build personalized insights.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {recurring.map(([topic, count]) => (
                <div
                  key={topic}
                  className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/20 bg-amber-500/10 p-3.5 text-xs"
                >
                  <span className="flex items-center gap-2 text-amber-100">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                    {topic}
                  </span>
                  <span className="shrink-0 rounded-full bg-amber-500/20 px-2.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                    {count}×
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: Skill Analytics Chart */}
      {subTab === "analytics" && (
        <section className="rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-5 shadow-lg space-y-4">
          <div>
            <h3 className="text-sm font-bold text-white">Score Trend Across Attempts</h3>
            <p className="text-xs text-slate-400">
              Overall score, technical knowledge, and communication clarity over time.
            </p>
          </div>
          {series.length < 2 ? (
            <p className="py-10 text-center text-xs text-slate-400">
              Complete at least 2 scored interviews to visualize your improvement curve.
            </p>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                  <XAxis dataKey="label" stroke="#94a3b8" fontSize={12} />
                  <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0e122c",
                      borderColor: "rgba(139,92,246,0.35)",
                      borderRadius: "12px",
                      color: "#fff",
                    }}
                  />
                  <Legend />
                  <Line type="monotone" dataKey="score" name="Overall" stroke="#a855f7" strokeWidth={3} />
                  <Line type="monotone" dataKey="technical" name="Technical" stroke="#38bdf8" strokeWidth={2} />
                  <Line type="monotone" dataKey="communication" name="Communication" stroke="#34d399" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
