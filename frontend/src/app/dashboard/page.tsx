"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Award,
  BookOpen,
  CheckCircle2,
  Circle,
  Clock,
  Download,
  Flame,
  Mic,
  Sparkles,
  TrendingUp,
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
import { API_BASE, apiFetch } from "@/lib/api";

interface DashboardResponse {
  period: string;
  profile: {
    name: string;
    estimated_cefr: string;
    cefr_note: string;
    daily_goal_minutes: number;
  };
  summary: {
    total_speaking_minutes: number;
    period_speaking_minutes: number;
    today_speaking_minutes: number;
    streak_days: number;
    vocab_learned: number;
    vocab_total: number;
    grammar_accuracy_pct: number | null;
    avg_wpm: number | null;
    total_fillers: number;
    total_words: number;
    sessions_count: number;
    pronunciation_attempts: number;
  };
  chart_series: Array<{
    date: string;
    speaking_minutes: number;
    words_spoken: number;
    filler_words: number;
    grammar_accuracy: number | null;
  }>;
  recent_conversations: Array<{
    id: number;
    mode: string;
    topic: string;
    duration_seconds: number;
    user_words_count: number;
    avg_wpm: number;
    started_at: string;
  }>;
  common_mistakes: Array<{
    id: number;
    category: string;
    original: string;
    corrected: string;
    occurrences: number;
  }>;
}

interface DailyPlanStep {
  id: string;
  title: string;
  minutes: number;
  mode: string;
  completed: boolean;
  description: string;
}

export default function DashboardPage() {
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly">("weekly");
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [dailySteps, setDailySteps] = useState<DailyPlanStep[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dash, plan] = await Promise.all([
        apiFetch<DashboardResponse>(`/api/dashboard?period=${period}`),
        apiFetch<{ steps: DailyPlanStep[] }>("/api/daily-plan"),
      ]);
      setData(dash);
      setDailySteps(plan.steps);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const toggleStep = async (stepId: string) => {
    try {
      const res = await apiFetch<{ steps: DailyPlanStep[] }>(`/api/daily-plan/${stepId}/toggle`, {
        method: "POST",
      });
      setDailySteps(res.steps);
    } catch {
      // ignore
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-10 w-64 bg-muted rounded-lg" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-card border border-border rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-6">
        <h2 className="text-lg font-semibold text-rose-400">Backend Connection Needed</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Start the local FastAPI backend on port 8000 to view your analytics. ({error})
        </p>
      </div>
    );
  }

  const s = data?.summary;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Welcome back, {data?.profile.name || "Developer"}
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            100% local English communication coach • Informal CEFR Estimate:{" "}
            <span className="font-semibold text-indigo-400">{data?.profile.estimated_cefr || "B1"}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-card p-1">
            {(["daily", "weekly", "monthly"] as const).map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors ${
                  period === p ? "bg-indigo-500 text-white" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <a
            href={`${API_BASE}/api/reports/export?format=csv&period=${period}`}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-card text-xs font-medium hover:bg-muted"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </a>
          <a
            href={`${API_BASE}/api/reports/export?format=pdf&period=${period}`}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-card text-xs font-medium hover:bg-muted"
          >
            <Download className="h-3.5 w-3.5" /> PDF
          </a>
          <Link
            href="/voice"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-semibold shadow-sm"
          >
            <Mic className="h-3.5 w-3.5" /> Start AI Voice Call
          </Link>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Today&apos;s Speaking</span>
            <Clock className="h-4 w-4 text-indigo-400" />
          </div>
          <div className="mt-2 text-2xl font-bold">
            {s?.today_speaking_minutes ?? 0} <span className="text-sm font-normal text-muted-foreground">min</span>
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            Goal: {data?.profile.daily_goal_minutes ?? 30} min • Total: {s?.total_speaking_minutes ?? 0} min
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Learning Streak</span>
            <Flame className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-bold">
            {s?.streak_days ?? 0} <span className="text-sm font-normal text-muted-foreground">days</span>
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            {s?.sessions_count ?? 0} total voice/text sessions
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Grammar Accuracy</span>
            <Sparkles className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-bold">
            {s?.grammar_accuracy_pct !== null && s?.grammar_accuracy_pct !== undefined
              ? `${s.grammar_accuracy_pct}%`
              : "—"}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            {s?.avg_wpm ? `Avg Pace: ${s.avg_wpm} WPM` : "Complete a voice turn to measure WPM"}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Vocabulary Learned</span>
            <BookOpen className="h-4 w-4 text-violet-400" />
          </div>
          <div className="mt-2 text-2xl font-bold">
            {s?.vocab_learned ?? 0}{" "}
            <span className="text-sm font-normal text-muted-foreground">/ {s?.vocab_total ?? 0}</span>
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            Fillers tracked ({period}): {s?.total_fillers ?? 0}
          </div>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Progress Chart */}
        <div className="lg:col-span-2 rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-indigo-400" /> Speaking & Fluency Activity
              </h2>
              <p className="text-xs text-muted-foreground">Real recorded speaking minutes over time</p>
            </div>
          </div>

          {data && data.chart_series.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.chart_series}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                  <YAxis tick={{ fontSize: 11 }} stroke="#94a3b8" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#111827",
                      borderColor: "#1e293b",
                      borderRadius: "8px",
                      fontSize: "12px",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="speaking_minutes"
                    name="Speaking (min)"
                    stroke="#6366f1"
                    fill="#6366f1"
                    fillOpacity={0.2}
                  />
                  <Area
                    type="monotone"
                    dataKey="filler_words"
                    name="Filler Words"
                    stroke="#f59e0b"
                    fill="#f59e0b"
                    fillOpacity={0.12}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-64 flex flex-col items-center justify-center text-center border border-dashed border-border rounded-lg p-6">
              <Activity className="h-8 w-8 text-muted-foreground mb-2" />
              <p className="text-sm font-medium">No speaking activity recorded for this period yet</p>
              <p className="text-xs text-muted-foreground mt-1">
                Start a voice call or practice session to see real analytics here.
              </p>
            </div>
          )}
        </div>

        {/* Today's 30-Minute Plan */}
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <Award className="h-4 w-4 text-emerald-400" /> Today&apos;s 30-Min Plan
            </h2>
            <Link href="/daily-practice" className="text-xs text-indigo-400 hover:underline">
              Open
            </Link>
          </div>
          <div className="space-y-2.5">
            {dailySteps.map((step) => (
              <button
                key={step.id}
                onClick={() => toggleStep(step.id)}
                className="w-full text-left flex items-start gap-3 p-2.5 rounded-lg border border-border hover:bg-muted/50 transition-colors"
              >
                {step.completed ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 mt-0.5 shrink-0" />
                ) : (
                  <Circle className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-medium ${step.completed ? "line-through text-muted-foreground" : ""}`}>
                      {step.title}
                    </span>
                    <span className="text-[11px] text-muted-foreground">{step.minutes}m</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-1">{step.description}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Grid: Recent Conversations + Common Mistakes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-border bg-card p-5">
          <h2 className="text-base font-semibold mb-3">Recent Conversations</h2>
          {data && data.recent_conversations.length > 0 ? (
            <div className="space-y-2.5">
              {data.recent_conversations.map((c) => (
                <div key={c.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/40 border border-border">
                  <div>
                    <div className="text-sm font-medium">{c.topic}</div>
                    <div className="text-xs text-muted-foreground capitalize">
                      {c.mode} • {c.user_words_count} words • {c.duration_seconds}s
                    </div>
                  </div>
                  {c.avg_wpm > 0 && (
                    <span className="text-xs font-medium px-2 py-1 rounded bg-indigo-500/15 text-indigo-400">
                      {c.avg_wpm} WPM
                    </span>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground py-6 text-center border border-dashed border-border rounded-lg">
              No conversations yet. Click &ldquo;Start AI Voice Call&rdquo; to begin!
            </p>
          )}
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold">Common Mistakes to Review</h2>
            <Link href="/mistakes" className="text-xs text-indigo-400 hover:underline">
              View All
            </Link>
          </div>
          {data && data.common_mistakes.length > 0 ? (
            <div className="space-y-2.5">
              {data.common_mistakes.map((m) => (
                <div key={m.id} className="p-3 rounded-lg bg-muted/40 border border-border space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] uppercase tracking-wider text-amber-400 font-semibold">
                      {m.category}
                    </span>
                    <span className="text-[11px] text-muted-foreground">{m.occurrences}x</span>
                  </div>
                  <p className="text-xs text-rose-400 line-through">{m.original}</p>
                  <p className="text-xs text-emerald-400 font-medium">{m.corrected}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground py-6 text-center border border-dashed border-border rounded-lg">
              No grammar mistakes logged yet. Your corrections will appear here automatically.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
