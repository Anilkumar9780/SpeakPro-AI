"use client";

import { backendFetch } from "@/lib/api";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Clock, Play, Trash2, FileText } from "lucide-react";
import { API_BASE } from "@/lib/api";
import { AIInterviewItem } from "@/lib/aiInterviewTypes";

export default function AIInterviewHistoryPage() {
  const [interviews, setInterviews] = useState<AIInterviewItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadHistory = async () => {
    setLoading(true);
    try {
      const res = await backendFetch(`${API_BASE}/api/v1/interviews/history`);
      if (res.ok) {
        const data = await res.json();
        setInterviews(data.interviews || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const handleDelete = async (id: number) => {
    const res = await backendFetch(`${API_BASE}/api/v1/interviews/${id}`, { method: "DELETE" });
    if (res.ok) {
      setInterviews((prev) => prev.filter((item) => item.id !== id));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <Link href="/ai-interview" className="text-xs text-indigo-400 hover:underline inline-flex items-center gap-1 mb-1">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to AI Interview
          </Link>
          <h1 className="text-2xl font-bold tracking-tight">Interview History</h1>
          <p className="text-sm text-muted-foreground">Review reports, resume incomplete interviews, or delete local interview data.</p>
        </div>
        <Link
          href="/ai-interview/setup"
          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
        >
          Start New Interview
        </Link>
      </div>

      {loading ? (
        <div className="text-sm text-muted-foreground py-12 text-center">Loading interview history...</div>
      ) : interviews.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">
          No interviews recorded yet.
        </div>
      ) : (
        <div className="space-y-3">
          {interviews.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-border bg-card p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-sm">{item.target_role}</span>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                    {item.interview_type}
                  </span>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-400 capitalize">
                    {item.focus_mode} • {item.difficulty}
                  </span>
                </div>
                <div className="text-xs text-muted-foreground flex items-center gap-3 flex-wrap">
                  <span>Candidate: {item.candidate_name}</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" /> {item.duration_minutes}m
                  </span>
                  <span>Status: {item.status.replace("_", " ")}</span>
                  {item.overall_score !== null && (
                    <span className="text-emerald-400 font-semibold">Practice Est: {Math.round(item.overall_score)}%</span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {item.status === "completed" ? (
                  <Link
                    href={`/ai-interview/result/${item.id}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium"
                  >
                    <FileText className="h-3.5 w-3.5" /> View Report
                  </Link>
                ) : (
                  <Link
                    href={`/ai-interview/device-check?id=${item.id}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 text-amber-400 border border-amber-500/30 text-xs font-medium"
                  >
                    <Play className="h-3.5 w-3.5" /> Resume
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => handleDelete(item.id)}
                  className="p-2 rounded-lg border border-rose-500/30 text-rose-400 hover:bg-rose-500/10"
                  title="Delete interview & uploaded resume"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
