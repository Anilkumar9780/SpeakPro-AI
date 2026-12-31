"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Flame,
  Mic,
  Star,
  Target,
  Trophy,
} from "lucide-react";
import {
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { API_BASE, apiFetch } from "@/lib/api";

interface ReportData {
  period: string;
  profile?: {
    name: string;
    estimated_cefr: string;
    cefr_note: string;
    daily_goal_minutes: number;
  };
  summary: {
    total_speaking_minutes: number;
    period_speaking_minutes: number;
    today_speaking_minutes?: number;
    streak_days: number;
    vocab_learned: number;
    vocab_total: number;
    grammar_accuracy_pct: number | null;
    avg_wpm: number | null;
    total_fillers: number;
    total_words?: number;
    sessions_count: number;
    pronunciation_attempts?: number;
  };
  chart_series: Array<{
    date: string;
    speaking_minutes: number;
    words_spoken: number;
    filler_words: number;
    grammar_accuracy?: number | null;
  }>;
  recent_conversations?: Array<{
    id: number;
    mode: string;
    topic: string;
    duration_seconds: number;
    user_words_count: number;
    avg_wpm: number;
    started_at: string;
  }>;
  common_mistakes?: Array<{
    id: number;
    category: string;
    original: string;
    corrected: string;
    occurrences: number;
  }>;
}

function formatPracticeTime(minutes: number): string {
  if (minutes >= 60) {
    return `${(minutes / 60).toFixed(1)} hrs`;
  }
  return `${minutes.toFixed(1)} min`;
}

function formatDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export default function ReportsPage() {
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly">("monthly");
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiFetch<ReportData>(`/api/dashboard?period=${period}`)
      .then((res) => setData(res))
      .catch(() => { })
      .finally(() => setLoading(false));
  }, [period]);

  const summary = data?.summary;
  const chartSeries = useMemo(() => {
    return (data?.chart_series ?? []).map((pt) => ({
      ...pt,
      shortDate: pt.date.slice(5),
      accuracy: pt.grammar_accuracy ?? null,
    }));
  }, [data?.chart_series]);

  const skillsData = useMemo(() => {
    if (!summary) return [];
    const items: Array<{ name: string; value: number; display: string; color: string }> = [];

    if (summary.grammar_accuracy_pct !== null) {
      items.push({
        name: "Grammar",
        value: Math.max(0, Math.min(100, Math.round(summary.grammar_accuracy_pct))),
        display: `${Math.round(summary.grammar_accuracy_pct)}%`,
        color: "#38bdf8",
      });
    }
    if (summary.vocab_total > 0) {
      const pct = Math.round((summary.vocab_learned / summary.vocab_total) * 100);
      items.push({
        name: "Vocabulary",
        value: Math.max(0, Math.min(100, pct)),
        display: `${pct}%`,
        color: "#34d399",
      });
    }
    if (summary.avg_wpm !== null && summary.avg_wpm > 0) {
      const fluencyPct = Math.max(0, Math.min(100, Math.round((summary.avg_wpm / 140) * 100)));
      items.push({
        name: "Fluency",
        value: fluencyPct,
        display: `${summary.avg_wpm} wpm`,
        color: "#818cf8",
      });
    }
    if (summary.total_words && summary.total_words > 0) {
      const fillerRatio = summary.total_fillers / Math.max(1, summary.total_words);
      const clarityPct = Math.max(0, Math.min(100, Math.round((1 - Math.min(1, fillerRatio * 5)) * 100)));
      items.push({
        name: "Speaking",
        value: clarityPct,
        display: `${clarityPct}%`,
        color: "#c084fc",
      });
    }
    if (summary.pronunciation_attempts && summary.pronunciation_attempts > 0) {
      const pronScore = Math.min(100, summary.pronunciation_attempts * 10);
      items.push({
        name: "Pronunciation",
        value: pronScore,
        display: `${summary.pronunciation_attempts} drills`,
        color: "#fb923c",
      });
    }
    return items;
  }, [summary]);

  const pieChartData = useMemo(() => {
    const positive = skillsData.filter((s) => s.value > 0);
    if (positive.length > 0) return positive;
    return [{ name: "No Data", value: 1, display: "—", color: "rgba(148,163,184,0.22)" }];
  }, [skillsData]);

  const recentConversations = data?.recent_conversations ?? [];
  const overallCenterLabel =
    summary?.grammar_accuracy_pct !== null && summary?.grammar_accuracy_pct !== undefined
      ? `${Math.round(summary.grammar_accuracy_pct)}%`
      : "—";

  return (
    <main className="mx-auto space-y-3 p-0 md:p-0">
      {/* Top Hero Banner */}
      <header className="relative overflow-hidden rounded-3xl border border-violet-500/25 bg-[#0c1029] p-6 md:p-7 shadow-2xl">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-20 -left-16 h-64 w-64 rounded-full bg-violet-600/25 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute right-0 top-0 h-full w-1/2 bg-gradient-to-l from-indigo-900/35 to-transparent"
        />
        <div className="pointer-events-none absolute inset-0 hidden lg:block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/interview-hero-robot.jpg"
            alt=""
            className="absolute right-6 top-1/2 h-[115%] w-[360px] -translate-y-1/2 object-cover object-center opacity-75 mix-blend-lighten"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0c1029] via-[#0c1029]/85 to-transparent" />
        </div>

        <div className="relative z-10 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-xl space-y-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/30 bg-violet-500/15 px-3 py-1 text-[11px] font-semibold text-violet-200">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
              Track Your Growth
            </span>
            <h1 className="text-3xl font-extrabold tracking-tight text-white md:text-4xl">
              Progress{" "}
              <span className="bg-gradient-to-r from-cyan-400 via-sky-400 to-violet-400 bg-clip-text text-transparent">
                Reports
              </span>
            </h1>
            <p className="text-sm text-slate-300">
              Track your learning journey with real metrics from your local history.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <a
                href={`${API_BASE}/api/reports/export?format=csv&period=${period}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/15"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </a>
              <a
                href={`${API_BASE}/api/reports/export?format=pdf&period=${period}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg shadow-violet-600/30 transition hover:brightness-110"
              >
                <Download className="h-3.5 w-3.5" />
                Export PDF
              </a>
            </div>
          </div>

          <div className="hidden lg:block pr-44 text-right">
            <p className="text-lg font-semibold italic leading-snug text-white/90">
              Your Progress,
              <br />
              Our Priority!
            </p>
          </div>
        </div>
      </header>

      {/* 4 KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex items-center gap-3.5 rounded-2xl border border-violet-500/20 bg-[#10142f] p-4 shadow-lg">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600/30 to-fuchsia-600/20 text-violet-300 ring-1 ring-violet-500/30">
            <Mic className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-slate-400">Total Practice Time</p>
            <p className="mt-0.5 text-2xl font-extrabold tracking-tight text-white">
              {summary ? formatPracticeTime(summary.total_speaking_minutes) : loading ? "..." : "0 min"}
            </p>
            {summary && (
              <p className="text-[10px] text-emerald-400">
                {formatPracticeTime(summary.period_speaking_minutes)} this period
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3.5 rounded-2xl border border-emerald-500/20 bg-[#10142f] p-4 shadow-lg">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500/25 to-cyan-500/20 text-emerald-300 ring-1 ring-emerald-500/30">
            <Target className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-slate-400">Overall Accuracy</p>
            <p className="mt-0.5 text-2xl font-extrabold tracking-tight text-white">
              {summary?.grammar_accuracy_pct !== null && summary?.grammar_accuracy_pct !== undefined
                ? `${Math.round(summary.grammar_accuracy_pct)}%`
                : loading
                  ? "..."
                  : "—"}
            </p>
            <p className="text-[10px] text-slate-400">Grammar check accuracy</p>
          </div>
        </div>

        <div className="flex items-center gap-3.5 rounded-2xl border border-indigo-500/20 bg-[#10142f] p-4 shadow-lg">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500/30 to-blue-500/20 text-indigo-300 ring-1 ring-indigo-500/30">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-slate-400">Sessions Completed</p>
            <p className="mt-0.5 text-2xl font-extrabold tracking-tight text-white">
              {summary ? summary.sessions_count : loading ? "..." : 0}
            </p>
            <p className="text-[10px] text-slate-400">
              {summary?.total_words ?? 0} words spoken
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3.5 rounded-2xl border border-amber-500/20 bg-[#10142f] p-4 shadow-lg">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500/30 to-orange-500/20 text-amber-300 ring-1 ring-amber-500/30">
            <Flame className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-slate-400">Learning Streak</p>
            <p className="mt-0.5 text-2xl font-extrabold tracking-tight text-white">
              {summary ? `${summary.streak_days} Days` : loading ? "..." : "0 Days"}
            </p>
            <p className="text-[10px] text-slate-400">
              {summary?.avg_wpm ? `${summary.avg_wpm} avg WPM` : "Keep practicing daily"}
            </p>
          </div>
        </div>
      </section>

      {/* Main Charts Row */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Your Learning Progress Line Chart */}
        <div className="rounded-2xl border border-violet-500/20 bg-[#10142f] p-5 shadow-xl lg:col-span-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300">
                <BarChart3 className="h-4 w-4" />
              </div>
              <h2 className="text-sm font-bold text-white">Your Learning Progress</h2>
            </div>

            <div className="inline-flex items-center rounded-xl border border-white/10 bg-[#0b0f26] p-1 text-xs">
              {(
                [
                  { id: "daily", label: "1D" },
                  { id: "weekly", label: "7D" },
                  { id: "monthly", label: "30D" },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPeriod(item.id)}
                  className={`rounded-lg px-3 py-1 font-semibold transition ${period === item.id
                      ? "bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow"
                      : "text-slate-400 hover:text-white"
                    }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mb-3 flex flex-wrap items-center gap-4 text-[11px] text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-fuchsia-400" />
              Accuracy (%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-400" />
              Speaking Time (min)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
              Fillers
            </span>
          </div>

          {chartSeries.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartSeries} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis dataKey="shortDate" tick={{ fontSize: 11, fill: "#94a3b8" }} stroke="rgba(148,163,184,0.2)" />
                  <YAxis tick={{ fontSize: 11, fill: "#94a3b8" }} stroke="rgba(148,163,184,0.2)" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0b0f26",
                      borderColor: "rgba(139,92,246,0.35)",
                      borderRadius: "12px",
                      fontSize: "12px",
                      color: "#fff",
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="accuracy"
                    name="Accuracy (%)"
                    stroke="#d946ef"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: "#d946ef" }}
                    connectNulls
                  />
                  <Line
                    type="monotone"
                    dataKey="speaking_minutes"
                    name="Speaking (min)"
                    stroke="#38bdf8"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: "#38bdf8" }}
                  />
                  <Line
                    type="monotone"
                    dataKey="filler_words"
                    name="Fillers"
                    stroke="#fb923c"
                    strokeWidth={2}
                    dot={{ r: 3, fill: "#fb923c" }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-white/10 bg-[#0b0f26]/60 px-6 text-center">
              <BarChart3 className="mb-2 h-8 w-8 text-slate-500" />
              <p className="text-sm font-medium text-slate-300">No activity recorded for this period yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Complete a voice call, conversation, or grammar check to see real progress trends here.
              </p>
            </div>
          )}
        </div>

        {/* Skills Breakdown Donut Chart */}
        <div className="flex flex-col rounded-2xl border border-violet-500/20 bg-[#10142f] p-5 shadow-xl lg:col-span-4">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-white">Skills Breakdown</h2>
            <Link
              href="/mistakes"
              className="inline-flex items-center gap-1 text-xs font-semibold text-violet-300 transition hover:text-violet-200"
            >
              View Details
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="flex flex-1 flex-col items-center justify-center gap-4 sm:flex-row lg:flex-col xl:flex-row">
            <div className="relative h-44 w-44 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieChartData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={72}
                    paddingAngle={skillsData.length > 1 ? 3 : 0}
                    stroke="none"
                  >
                    {pieChartData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0b0f26",
                      borderColor: "rgba(139,92,246,0.35)",
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-2xl font-extrabold text-white">{overallCenterLabel}</span>
                <span className="text-[11px] text-slate-400">Overall</span>
              </div>
            </div>

            <div className="w-full space-y-2.5">
              {skillsData.length > 0 ? (
                skillsData.map((item) => (
                  <div key={item.name} className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-2 text-slate-300">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                      {item.name}
                    </span>
                    <span className="font-semibold text-white">{item.display}</span>
                  </div>
                ))
              ) : (
                <p className="text-center text-xs text-slate-400">
                  Practice speaking, grammar, or vocabulary to build your real skills breakdown.
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Bottom Row: Recent Activity + Quick Stats */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Recent Activity */}
        <div className="rounded-2xl border border-violet-500/20 bg-[#10142f] p-5 shadow-xl lg:col-span-7">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300">
                <Clock className="h-4 w-4" />
              </div>
              <h2 className="text-sm font-bold text-white">Recent Activity</h2>
            </div>
            <Link
              href="/conversation"
              className="inline-flex items-center gap-1 text-xs font-semibold text-violet-300 transition hover:text-violet-200"
            >
              View All
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {recentConversations.length > 0 ? (
            <div className="relative space-y-3 pl-5">
              <div
                aria-hidden
                className="absolute bottom-2 left-[7px] top-2 w-0.5 bg-gradient-to-b from-violet-500/70 via-indigo-500/40 to-transparent"
              />
              {recentConversations.map((session) => (
                <div
                  key={session.id}
                  className="relative flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/5 bg-[#0b0f26]/80 px-3.5 py-2.5"
                >
                  <span
                    aria-hidden
                    className="absolute -left-[18px] top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full bg-violet-400 ring-4 ring-[#10142f]"
                  />
                  <div className="flex min-w-0 flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-3">
                    <span className="shrink-0 text-[11px] text-slate-400">
                      {formatDateTime(session.started_at)}
                    </span>
                    <div className="flex items-center gap-2 min-w-0">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                      <span className="truncate text-xs font-medium text-white">
                        {session.mode}
                        {session.topic ? `: ${session.topic}` : ""}
                      </span>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-violet-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-violet-200">
                    {Math.max(1, Math.round(session.duration_seconds / 60))} min • {session.user_words_count} words
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-white/10 bg-[#0b0f26]/60 px-4 py-8 text-center">
              <p className="text-xs font-medium text-slate-300">No recent conversations logged yet</p>
              <p className="mt-1 text-[11px] text-slate-500">
                Start a session in AI Voice Coach or Conversation Practice to populate your timeline.
              </p>
            </div>
          )}
        </div>

        {/* Quick Stats */}
        <div className="rounded-2xl border border-violet-500/20 bg-[#10142f] p-5 shadow-xl lg:col-span-5">
          <div className="mb-4 flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300">
              <BarChart3 className="h-4 w-4" />
            </div>
            <h2 className="text-sm font-bold text-white">Quick Stats</h2>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2">
            <div className="flex flex-col items-center justify-center rounded-xl border border-white/5 bg-[#0b0f26] p-4 text-center">
              <Calendar className="mb-2 h-5 w-5 text-violet-400" />
              <span className="text-lg font-extrabold text-white">
                {data?.profile?.daily_goal_minutes ?? 30} min
              </span>
              <span className="text-[11px] text-slate-400">Daily Goal</span>
            </div>

            <div className="flex flex-col items-center justify-center rounded-xl border border-white/5 bg-[#0b0f26] p-4 text-center">
              <CheckCircle2 className="mb-2 h-5 w-5 text-emerald-400" />
              <span className="text-lg font-extrabold text-white">
                {summary?.sessions_count ?? 0}
              </span>
              <span className="text-[11px] text-slate-400">Sessions</span>
            </div>

            <div className="flex flex-col items-center justify-center rounded-xl border border-white/5 bg-[#0b0f26] p-4 text-center">
              <Trophy className="mb-2 h-5 w-5 text-amber-400" />
              <span className="text-lg font-extrabold text-white">
                {summary?.grammar_accuracy_pct !== null && summary?.grammar_accuracy_pct !== undefined
                  ? `${Math.round(summary.grammar_accuracy_pct)}%`
                  : "—"}
              </span>
              <span className="text-[11px] text-slate-400">Accuracy</span>
            </div>

            <div className="flex flex-col items-center justify-center rounded-xl border border-white/5 bg-[#0b0f26] p-4 text-center">
              <Clock className="mb-2 h-5 w-5 text-sky-400" />
              <span className="text-lg font-extrabold text-white">
                {summary ? formatPracticeTime(summary.total_speaking_minutes) : "0 min"}
              </span>
              <span className="text-[11px] text-slate-400">Practice Time</span>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
