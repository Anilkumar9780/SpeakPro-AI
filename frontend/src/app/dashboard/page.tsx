"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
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
  const [accountName, setAccountName] = useState("");
  const [accountAvatar, setAccountAvatar] = useState<string | null>(null);
  useEffect(() => {
    apiFetch<{ full_name: string; profile_image?: string | null }>("/api/v1/auth/me")
      .then((user) => {
        setAccountName(user.full_name.split(/\s+/)[0]);
        setAccountAvatar(user.profile_image || null);
      })
      .catch(() => {});
  }, []);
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
        <div className="h-12 w-72 bg-muted/60 rounded-xl" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 glass-card rounded-2xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-80 glass-card rounded-2xl" />
          <div className="h-80 glass-card rounded-2xl" />
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="glass-card rounded-2xl border-rose-500/40 bg-rose-500/10 p-6">
        <h2 className="text-lg font-semibold text-rose-400">Backend Connection Needed</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Start the local FastAPI backend on port 8000 to view your analytics. ({error})
        </p>
      </div>
    );
  }

  const s = data?.summary;
  const kpis = [
    {
      label: "Today's Speaking",
      value: `${s?.today_speaking_minutes ?? 0}`,
      unit: "min",
      sub: `Goal: ${data?.profile.daily_goal_minutes ?? 30} min • Total: ${s?.total_speaking_minutes ?? 0} min`,
      icon: Clock,
      iconColor: "text-[#8B5CF6] dark:text-[#A78BFA]",
      iconBg: "bg-[#6C3BFF]/15 border-[#8B5CF6]/30",
    },
    {
      label: "Learning Streak",
      value: `${s?.streak_days ?? 0}`,
      unit: "days",
      sub: `${s?.sessions_count ?? 0} total voice/text sessions`,
      icon: Flame,
      iconColor: "text-amber-400",
      iconBg: "bg-amber-500/15 border-amber-500/30",
    },
    {
      label: "Grammar Accuracy",
      value:
        s?.grammar_accuracy_pct !== null && s?.grammar_accuracy_pct !== undefined
          ? `${s.grammar_accuracy_pct}%`
          : "—",
      unit: "",
      sub: s?.avg_wpm ? `Avg Pace: ${s.avg_wpm} WPM` : "Complete a voice turn to measure WPM",
      icon: Sparkles,
      iconColor: "text-emerald-500 dark:text-[#29E6B2]",
      iconBg: "bg-emerald-500/15 border-emerald-500/30",
    },
    {
      label: "Vocabulary Learned",
      value: `${s?.vocab_learned ?? 0}`,
      unit: `/ ${s?.vocab_total ?? 0}`,
      sub: `Fillers tracked (${period}): ${s?.total_fillers ?? 0}`,
      icon: BookOpen,
      iconColor: "text-violet-500 dark:text-[#C4B5FD]",
      iconBg: "bg-violet-500/15 border-violet-500/30",
    },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="space-y-6"
    >
      {/* Header Banner */}
      <div className="glass-card rounded-2xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-center gap-4">
          {accountAvatar ? (
            <img
              src={accountAvatar}
              alt={accountName || "Account avatar"}
              referrerPolicy="no-referrer"
              className="h-12 w-12 rounded-full object-cover border-2 border-[#8B5CF6]/50 shadow-md shrink-0"
            />
          ) : null}
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Welcome back, <span className="text-gradient-purple">{accountName || "learner"}!</span>
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              100% local English communication coach • Informal CEFR Estimate:{" "}
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-[#6C3BFF]/20 border border-[#8B5CF6]/35 text-[#6C3BFF] dark:text-[#C4B5FD]">
                {data?.profile.estimated_cefr || "B1"}
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-border bg-muted/50 p-1 backdrop-blur-md">
            {(["daily", "weekly", "monthly"] as const).map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg capitalize transition-all ${
                  period === p
                    ? "bg-[#6C3BFF] text-white shadow-[0_0_16px_-4px_rgba(124,58,237,0.8)]"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <a
            href={`${API_BASE}/api/reports/export?format=csv&period=${period}`}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-muted/40 hover:bg-muted text-xs font-medium transition-colors"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </a>
          <a
            href={`${API_BASE}/api/reports/export?format=pdf&period=${period}`}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-muted/40 hover:bg-muted text-xs font-medium transition-colors"
          >
            <Download className="h-3.5 w-3.5" /> PDF
          </a>
          <Link
            href="/voice"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl glow-btn-purple text-xs font-semibold"
          >
            <Mic className="h-3.5 w-3.5" /> Start AI Voice Call
          </Link>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi, idx) => {
          const Icon = kpi.icon;
          return (
            <motion.div
              key={kpi.label}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: idx * 0.05 }}
              className="glass-card glass-card-hover rounded-2xl p-5"
            >
              <div className="flex items-center justify-between text-xs text-muted-foreground font-medium">
                <span>{kpi.label}</span>
                <div className={`h-8 w-8 rounded-lg border flex items-center justify-center ${kpi.iconBg}`}>
                  <Icon className={`h-4 w-4 ${kpi.iconColor}`} />
                </div>
              </div>
              <div className="mt-3 text-3xl font-extrabold tracking-tight">
                {kpi.value}{" "}
                {kpi.unit && <span className="text-sm font-medium text-muted-foreground">{kpi.unit}</span>}
              </div>
              <div className="mt-1.5 text-xs text-muted-foreground">{kpi.sub}</div>
            </motion.div>
          );
        })}
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Progress Chart */}
        <div className="lg:col-span-2 glass-card rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-[#8B5CF6]" /> Speaking &amp; Fluency Activity
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">Real recorded speaking minutes over time</p>
            </div>
          </div>

          {data && data.chart_series.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.chart_series}>
                  <defs>
                    <linearGradient id="dashPurple" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#8B5CF6" stopOpacity={0.45} />
                      <stop offset="95%" stopColor="#6C3BFF" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="dashAmber" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                  <YAxis tick={{ fontSize: 11 }} stroke="#94a3b8" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0B1026",
                      borderColor: "rgba(139,92,246,0.4)",
                      borderRadius: "12px",
                      fontSize: "12px",
                      color: "#f8fafc",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="speaking_minutes"
                    name="Speaking (min)"
                    stroke="#A78BFA"
                    strokeWidth={2.5}
                    fill="url(#dashPurple)"
                  />
                  <Area
                    type="monotone"
                    dataKey="filler_words"
                    name="Filler Words"
                    stroke="#f59e0b"
                    strokeWidth={2}
                    fill="url(#dashAmber)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-64 flex flex-col items-center justify-center text-center border border-dashed border-border rounded-xl p-6 bg-muted/20">
              <Activity className="h-8 w-8 text-[#8B5CF6] mb-2" />
              <p className="text-sm font-medium">No speaking activity recorded for this period yet</p>
              <p className="text-xs text-muted-foreground mt-1">
                Start a voice call or practice session to see real analytics here.
              </p>
            </div>
          )}
        </div>

        {/* Today's 30-Minute Plan */}
        <div className="glass-card rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="text-base font-bold flex items-center gap-2">
              <Award className="h-4 w-4 text-[#29E6B2]" /> Today&apos;s 30-Min Plan
            </h2>
            <Link href="/daily-practice" className="text-xs font-semibold text-[#6C3BFF] dark:text-[#C4B5FD] hover:underline">
              Open
            </Link>
          </div>
          <div className="space-y-2.5">
            {dailySteps.map((step) => (
              <button
                key={step.id}
                onClick={() => toggleStep(step.id)}
                className="w-full text-left flex items-start gap-3 p-3 rounded-xl border border-border/80 bg-muted/30 hover:bg-muted/60 hover:border-[#8B5CF6]/40 transition-all"
              >
                {step.completed ? (
                  <CheckCircle2 className="h-4 w-4 text-[#29E6B2] mt-0.5 shrink-0" />
                ) : (
                  <Circle className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-semibold ${step.completed ? "line-through text-muted-foreground" : ""}`}>
                      {step.title}
                    </span>
                    <span className="text-[11px] font-medium text-[#6C3BFF] dark:text-[#C4B5FD]">{step.minutes}m</span>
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
        <div className="glass-card rounded-2xl p-5 sm:p-6">
          <h2 className="text-base font-bold mb-3.5">Recent Conversations</h2>
          {data && data.recent_conversations.length > 0 ? (
            <div className="space-y-2.5">
              {data.recent_conversations.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between p-3.5 rounded-xl bg-muted/30 border border-border/80 hover:border-[#8B5CF6]/35 transition-colors"
                >
                  <div>
                    <div className="text-sm font-semibold">{c.topic}</div>
                    <div className="text-xs text-muted-foreground capitalize mt-0.5">
                      {c.mode} • {c.user_words_count} words • {c.duration_seconds}s
                    </div>
                  </div>
                  {c.avg_wpm > 0 && (
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#6C3BFF]/20 border border-[#8B5CF6]/35 text-[#6C3BFF] dark:text-[#C4B5FD]">
                      {c.avg_wpm} WPM
                    </span>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground py-8 text-center border border-dashed border-border rounded-xl bg-muted/20">
              No conversations yet. Click &ldquo;Start AI Voice Call&rdquo; to begin!
            </p>
          )}
        </div>

        <div className="glass-card rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="text-base font-bold">Common Mistakes to Review</h2>
            <Link href="/mistakes" className="text-xs font-semibold text-[#6C3BFF] dark:text-[#C4B5FD] hover:underline">
              View All
            </Link>
          </div>
          {data && data.common_mistakes.length > 0 ? (
            <div className="space-y-2.5">
              {data.common_mistakes.map((m) => (
                <div key={m.id} className="p-3.5 rounded-xl bg-muted/30 border border-border/80 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] uppercase tracking-wider text-amber-400 font-bold">
                      {m.category}
                    </span>
                    <span className="text-[11px] text-muted-foreground font-medium">{m.occurrences}x</span>
                  </div>
                  <p className="text-xs text-rose-400 line-through">{m.original}</p>
                  <p className="text-xs text-emerald-500 dark:text-[#29E6B2] font-medium">{m.corrected}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground py-8 text-center border border-dashed border-border rounded-xl bg-muted/20">
              No grammar mistakes logged yet. Your corrections will appear here automatically.
            </p>
          )}
        </div>
      </div>
    </motion.div>
  );
}
