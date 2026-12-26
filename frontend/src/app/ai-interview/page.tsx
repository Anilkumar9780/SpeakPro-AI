"use client";

import { backendFetch } from "@/lib/api";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  Briefcase,
  CheckCircle2,
  Clock,
  History,
  Play,
  Plus,
  Sparkles,
  TrendingUp,
  Video,
} from "lucide-react";
import { API_BASE } from "@/lib/api";
import { AIInterviewItem, INTERVIEW_TYPES } from "@/lib/aiInterviewTypes";

interface HistoryResponse {
  interviews: AIInterviewItem[];
  stats: {
    total_interviews: number;
    completed_interviews: number;
    incomplete_interviews: number;
    average_practice_score: number | null;
    skills_to_improve: string[];
  };
}

export default function AIInterviewLandingPage() {
  const [data, setData] = useState<HistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    backendFetch(`${API_BASE}/api/v1/interviews/history`)
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        if (res && Array.isArray(res.interviews)) setData(res);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const interviews = data?.interviews ?? [];
  const stats = data?.stats;
  const incomplete = interviews.find((i) =>
    ["setup", "ready", "in_progress", "paused"].includes(i.status)
  );
  const recentCompleted = interviews.filter((i) => i.status === "completed").slice(0, 4);

  return (
    <div className="space-y-6">
      {/* Hero Header */}
      <div className="rounded-2xl border border-indigo-500/20 bg-gradient-to-br from-indigo-500/10 via-violet-500/5 to-card p-6 md:p-7 flex flex-col md:flex-row md:items-center md:justify-between gap-5">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/15 text-indigo-400 text-xs font-medium">
            <Video className="h-3.5 w-3.5" /> Simulated AI Video & Voice Interviews
          </div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">AI Interview Studio</h1>
          <p className="text-sm text-muted-foreground">
            Realistic, resume-aware interviews conducted by Alex using local Whisper, Qwen LLM, and Kokoro TTS.
            Practice in flexible mode or strict fullscreen mock interview mode.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {incomplete && (
            <Link
              href={
                incomplete.status === "setup"
                  ? `/ai-interview/setup?id=${incomplete.id}`
                  : incomplete.status === "ready"
                  ? `/ai-interview/device-check?id=${incomplete.id}`
                  : `/ai-interview/session/${incomplete.id}`
              }
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 text-sm font-semibold"
            >
              <Play className="h-4 w-4" /> Resume Incomplete
            </Link>
          )}
          <Link
            href="/ai-interview/setup"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white text-sm font-semibold shadow-lg shadow-indigo-500/20"
          >
            <Plus className="h-4 w-4" /> Start New Interview
          </Link>
        </div>
      </div>

      {/* Real Stored Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-border bg-card p-4 space-y-1">
          <div className="text-xs text-muted-foreground flex items-center justify-between">
            <span>Total Interviews</span>
            <Briefcase className="h-4 w-4 text-indigo-400" />
          </div>
          <div className="text-2xl font-bold">{loading ? "—" : stats?.total_interviews ?? 0}</div>
          <p className="text-[11px] text-muted-foreground">Stored locally on this device</p>
        </div>

        <div className="rounded-xl border border-border bg-card p-4 space-y-1">
          <div className="text-xs text-muted-foreground flex items-center justify-between">
            <span>Completed</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold">{loading ? "—" : stats?.completed_interviews ?? 0}</div>
          <p className="text-[11px] text-muted-foreground">
            {stats?.incomplete_interviews ? `${stats.incomplete_interviews} in progress` : "All sessions finalized"}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-4 space-y-1">
          <div className="text-xs text-muted-foreground flex items-center justify-between">
            <span>Recent Performance</span>
            <TrendingUp className="h-4 w-4 text-violet-400" />
          </div>
          <div className="text-2xl font-bold">
            {loading
              ? "—"
              : stats?.average_practice_score !== null && stats?.average_practice_score !== undefined
              ? `${stats.average_practice_score}%`
              : "No data yet"}
          </div>
          <p className="text-[11px] text-muted-foreground">Practice estimate across completed runs</p>
        </div>

        <div className="rounded-xl border border-border bg-card p-4 space-y-1">
          <div className="text-xs text-muted-foreground flex items-center justify-between">
            <span>Skills to Improve</span>
            <Sparkles className="h-4 w-4 text-amber-400" />
          </div>
          {stats?.skills_to_improve && stats.skills_to_improve.length > 0 ? (
            <div className="text-xs font-medium text-foreground line-clamp-2 pt-1">
              {stats.skills_to_improve.slice(0, 3).join(" • ")}
            </div>
          ) : (
            <div className="text-sm font-medium text-muted-foreground pt-1">
              Complete an interview to see focus areas
            </div>
          )}
        </div>
      </div>

      {/* Interview Types Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Choose Interview Type</h2>
          <Link href="/ai-interview/history" className="text-xs text-indigo-400 hover:underline flex items-center gap-1">
            <History className="h-3.5 w-3.5" /> View Full History
          </Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {INTERVIEW_TYPES.map((typeName) => (
            <Link
              key={typeName}
              href={`/ai-interview/setup?type=${encodeURIComponent(typeName)}`}
              className="group rounded-xl border border-border bg-card p-4 hover:border-indigo-500/50 hover:bg-indigo-500/5 transition-all flex items-center justify-between gap-2"
            >
              <div>
                <div className="text-sm font-semibold group-hover:text-indigo-400 transition-colors">
                  {typeName}
                </div>
                <div className="text-[11px] text-muted-foreground mt-0.5">
                  Adaptive Q&amp;A + Resume personalization
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-indigo-400 shrink-0" />
            </Link>
          ))}
        </div>
      </div>

      {/* Previous Interviews */}
      <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <Award className="h-4 w-4 text-indigo-400" /> Previous Interviews
          </h2>
          <Link href="/ai-interview/history" className="text-xs text-indigo-400 hover:underline">
            Manage All
          </Link>
        </div>

        {recentCompleted.length === 0 ? (
          <div className="py-8 text-center text-sm text-muted-foreground">
            No completed AI interviews yet. Click <strong>Start New Interview</strong> to begin your first session.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {recentCompleted.map((item) => (
              <Link
                key={item.id}
                href={`/ai-interview/result/${item.id}`}
                className="rounded-xl border border-border p-4 hover:border-indigo-500/40 transition-colors flex items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="font-semibold text-sm truncate">{item.target_role}</div>
                  <div className="text-xs text-muted-foreground flex items-center gap-2">
                    <span>{item.interview_type}</span>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" /> {item.duration_minutes}m
                    </span>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-bold text-indigo-400">
                    {item.overall_score !== null ? `${Math.round(item.overall_score)}%` : "Unscored"}
                  </div>
                  <div className="text-[10px] text-muted-foreground">Practice Est.</div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
