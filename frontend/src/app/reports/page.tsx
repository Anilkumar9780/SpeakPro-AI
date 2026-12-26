"use client";

import React, { useEffect, useState } from "react";
import { BarChart3, Download } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { API_BASE, apiFetch } from "@/lib/api";

interface ReportData {
  summary: {
    total_speaking_minutes: number;
    period_speaking_minutes: number;
    streak_days: number;
    vocab_learned: number;
    vocab_total: number;
    grammar_accuracy_pct: number | null;
    avg_wpm: number | null;
    total_fillers: number;
    sessions_count: number;
  };
  chart_series: Array<{
    date: string;
    speaking_minutes: number;
    words_spoken: number;
    filler_words: number;
  }>;
}

export default function ReportsPage() {
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly">("monthly");
  const [data, setData] = useState<ReportData | null>(null);

  useEffect(() => {
    apiFetch<ReportData>(`/api/dashboard?period=${period}`)
      .then(setData)
      .catch(() => {});
  }, [period]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <BarChart3 className="h-6 w-6 text-indigo-400" /> Progress Reports
          </h1>
          <p className="text-sm text-muted-foreground">
            Real metrics from your local SQLite learning history • Exportable as PDF or CSV
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-card p-1 text-xs">
            {(["daily", "weekly", "monthly"] as const).map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`px-3 py-1 rounded-md capitalize ${
                  period === p ? "bg-indigo-500 text-white" : "text-muted-foreground"
                }`}
              >
                {p}
              </button>
            ))}
          </div>
          <a
            href={`${API_BASE}/api/reports/export?format=csv&period=${period}`}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-card text-xs font-medium"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </a>
          <a
            href={`${API_BASE}/api/reports/export?format=pdf&period=${period}`}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-500 text-white text-xs font-medium"
          >
            <Download className="h-3.5 w-3.5" /> Export PDF
          </a>
        </div>
      </div>

      {data && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl border border-border bg-card">
              <div className="text-xs text-muted-foreground">Period Speaking</div>
              <div className="text-xl font-bold mt-1">{data.summary.period_speaking_minutes} min</div>
            </div>
            <div className="p-4 rounded-xl border border-border bg-card">
              <div className="text-xs text-muted-foreground">Avg Speed</div>
              <div className="text-xl font-bold mt-1">{data.summary.avg_wpm ?? "—"} WPM</div>
            </div>
            <div className="p-4 rounded-xl border border-border bg-card">
              <div className="text-xs text-muted-foreground">Grammar Accuracy</div>
              <div className="text-xl font-bold mt-1">
                {data.summary.grammar_accuracy_pct !== null ? `${data.summary.grammar_accuracy_pct}%` : "—"}
              </div>
            </div>
            <div className="p-4 rounded-xl border border-border bg-card">
              <div className="text-xs text-muted-foreground">Sessions</div>
              <div className="text-xl font-bold mt-1">{data.summary.sessions_count}</div>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card p-5">
            <h2 className="text-sm font-semibold mb-4">Words Spoken & Filler Words</h2>
            {data.chart_series.length > 0 ? (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.chart_series}>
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
                    <Bar dataKey="words_spoken" name="Words Spoken" fill="#6366f1" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="filler_words" name="Fillers" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground py-12 text-center">No activity data for this period yet.</p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
