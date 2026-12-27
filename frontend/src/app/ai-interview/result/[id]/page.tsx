"use client";

import { backendFetch } from "@/lib/api";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  History,
  Plus,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { API_BASE } from "@/lib/api";

export default function AIInterviewResultPage() {
  const params = useParams<{ id: string }>();
  const [payload, setPayload] = useState<{ interview: any; report: any } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    backendFetch(`${API_BASE}/api/v1/interviews/${params.id}/report`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setPayload(d);
      })
      .finally(() => setLoading(false));
  }, [params.id]);

  if (loading) {
    return <div className="py-16 text-center text-sm text-muted-foreground">Generating your practice interview report...</div>;
  }

  if (!payload) {
    return <div className="py-16 text-center text-sm text-rose-400">Interview report not found.</div>;
  }

  const { interview, report } = payload;
  const rubric = report.rubric || {};

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <Link href="/ai-interview" className="text-xs text-indigo-400 hover:underline inline-flex items-center gap-1 mb-1">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to AI Interview
          </Link>
          <h1 className="text-2xl font-bold tracking-tight">Interview Feedback Report</h1>
          <p className="text-xs text-muted-foreground">
            {interview.target_role} • {interview.interview_type} • {interview.difficulty}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => location.assign(API_BASE+"/api/v1/interviews/"+interview.id+"/report.pdf")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border text-xs font-medium hover:bg-muted"
          >
            <Download className="h-3.5 w-3.5" /> Download PDF Report
          </button>
          <Link
            href={`/ai-interview/setup?type=${encodeURIComponent(interview.interview_type)}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border text-xs font-medium hover:bg-muted"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Retry Interview
          </Link>
          <Link
            href="/ai-interview/setup"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
          >
            <Plus className="h-3.5 w-3.5" /> Start Another
          </Link>
        </div>
      </div>

      {/* Overall Score & Rubric */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="rounded-2xl border border-indigo-500/30 bg-indigo-500/10 p-6 flex flex-col justify-center items-center text-center space-y-2">
          <span className="text-[11px] uppercase tracking-wider text-indigo-400 font-semibold">
            Overall Practice Estimate
          </span>
          <div className="text-4xl font-extrabold">
            {report.overall_score !== null && report.overall_score !== undefined
              ? `${Math.round(report.overall_score)}%`
              : "Unscored"}
          </div>
          <p className="text-[11px] text-muted-foreground">{report.note}</p>
        </div>

        <div className="md:col-span-2 rounded-2xl border border-border bg-card p-5 space-y-3">
          <h2 className="text-sm font-semibold">Transparent Scoring Rubric</h2>
          <div className="space-y-2.5">
            {[
              ["Technical Knowledge", rubric.technical_knowledge],
              ["Communication Clarity", rubric.communication_clarity],
              ["Problem Solving", rubric.problem_solving],
              ["Answer completeness", rubric.answer_completeness??rubric.answer_structure],
              ["English grammar",rubric.english_grammar],["Vocabulary",rubric.vocabulary],["Experience examples",rubric.experience_examples],
              ["Role-Specific Knowledge", rubric.role_specific_knowledge],
            ].map(([label, val]) => (
              <div key={String(label)} className="space-y-1 text-xs">
                <div className="flex justify-between">
                  <span>{label}</span>
                  <span className="font-mono font-semibold">{val !== null && val !== undefined ? `${Math.round(Number(val))}%` : "Unavailable"}</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-muted overflow-hidden">
                  <div className="h-full bg-indigo-500" style={{ width: `${Math.min(100, Math.max(0, Number(val || 0)))}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Strengths, Weak Areas, Improvements */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-border bg-card p-4 space-y-2">
          <h3 className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5" /> Strengths
          </h3>
          <ul className="text-xs text-muted-foreground space-y-1 list-disc pl-4">
            {(report.strengths || []).map((s: string, i: number) => <li key={i}>{s}</li>)}
          </ul>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 space-y-2">
          <h3 className="text-xs font-semibold text-amber-400">Weak Areas</h3>
          <ul className="text-xs text-muted-foreground space-y-1 list-disc pl-4">
            {(report.weak_areas || []).length > 0
              ? report.weak_areas.map((w: string, i: number) => <li key={i}>{w}</li>)
              : <li>No major gaps flagged.</li>}
          </ul>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 space-y-2">
          <h3 className="text-xs font-semibold text-indigo-400 flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5" /> Recommended Improvements
          </h3>
          <ul className="text-xs text-muted-foreground space-y-1 list-disc pl-4">
            {(report.recommended_improvements || []).map((r: string, i: number) => <li key={i}>{r}</li>)}
          </ul>
          <Link href="/daily-practice" className="inline-block text-[11px] text-indigo-400 hover:underline pt-1">
            Practice Weak Topics →
          </Link>
        </div>
      </div>

      {/* Per-Question Breakdown */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Question-by-Question Review</h2>
          <Link href="/ai-interview/history" className="text-xs text-indigo-400 hover:underline inline-flex items-center gap-1">
            <History className="h-3.5 w-3.5" /> Interview History
          </Link>
        </div>

        {(report.questions || []).map((q: any, idx: number) => (
          <div key={q.id || idx} className="rounded-xl border border-border bg-card p-5 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-indigo-400">
                Q{idx + 1} • {q.section} {q.is_follow_up ? "(Follow-up)" : ""}
              </span>
              {q.score_estimate !== null && q.score_estimate !== undefined && (
                <span className="px-2 py-0.5 rounded bg-muted font-mono">{Math.round(q.score_estimate)}%</span>
              )}
            </div>
            <div className="text-sm font-medium">{q.question}</div>
            <div className="p-2.5 rounded-lg bg-muted/40">
              <span className="text-muted-foreground font-semibold">Your Answer: </span>
              <span>{q.answer || "(No answer recorded)"}</span>
            </div>
            <div>
              <span className="font-semibold">AI Feedback: </span>
              <span className="text-muted-foreground">{q.feedback}</span>
            </div>
            {Array.isArray(q.missing_concepts) && q.missing_concepts.length > 0 && (
              <div>
                <span className="font-semibold text-amber-400">Missing Concepts: </span>
                <span className="text-muted-foreground">{q.missing_concepts.join(", ")}</span>
              </div>
            )}
            {q.suggested_answer && (
              <div>
                <span className="font-semibold text-emerald-400">Suggested Improved Answer: </span>
                <span className="text-muted-foreground">{q.suggested_answer}</span>
              </div>
            )}
            {q.study?.length>0&&<p>Study next · {q.study.join(", ")}</p>}
            {q.technical_explanation && (
              <div>
                <span className="font-semibold text-indigo-400">What was correct </span>
                <span className="text-muted-foreground">{q.technical_explanation}</span>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
