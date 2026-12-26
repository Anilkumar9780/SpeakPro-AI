"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Circle, Sparkles } from "lucide-react";
import { apiFetch } from "@/lib/api";

interface DailyStep {
  id: string;
  title: string;
  minutes: number;
  mode: string;
  completed: boolean;
  description: string;
}

export default function DailyPracticePage() {
  const [steps, setSteps] = useState<DailyStep[]>([]);
  const [speakingMinutes, setSpeakingMinutes] = useState(0);
  const [introSample, setIntroSample] = useState("");
  const [assessment, setAssessment] = useState<{
    estimated_cefr: string;
    disclaimer: string;
    fluency_indicators: { wpm: number; vocab_diversity: number };
  } | null>(null);
  const [assessing, setAssessing] = useState(false);

  useEffect(() => {
    apiFetch<{ steps: DailyStep[]; speaking_minutes: number }>("/api/daily-plan")
      .then((d) => {
        setSteps(d.steps);
        setSpeakingMinutes(d.speaking_minutes);
      })
      .catch(() => {});
  }, []);

  const toggleStep = async (id: string) => {
    const res = await apiFetch<{ steps: DailyStep[] }>(`/api/daily-plan/${id}/toggle`, { method: "POST" });
    setSteps(res.steps);
  };

  const runAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!introSample.trim()) return;
    setAssessing(true);
    try {
      const res = await apiFetch<typeof assessment>("/api/assessment", {
        method: "POST",
        body: JSON.stringify({ intro_sample: introSample, self_reported_confidence: 3 }),
      });
      setAssessment(res);
    } finally {
      setAssessing(false);
    }
  };

  const routeForMode = (mode: string) => {
    if (mode === "pronunciation") return "/pronunciation";
    if (mode === "vocabulary") return "/vocabulary";
    if (mode === "mistakes") return "/mistakes";
    return "/voice";
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Daily 30-Minute Practice Plan</h1>
          <p className="text-sm text-muted-foreground">
            Structured daily routine • Today&apos;s speaking time: {speakingMinutes} min
          </p>
        </div>
      </div>

      <div className="space-y-3">
        {steps.map((step) => (
          <div
            key={step.id}
            className="flex items-center justify-between gap-4 p-4 rounded-xl border border-border bg-card"
          >
            <button onClick={() => toggleStep(step.id)} className="flex items-start gap-3 text-left flex-1">
              {step.completed ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-400 mt-0.5 shrink-0" />
              ) : (
                <Circle className="h-5 w-5 text-muted-foreground mt-0.5 shrink-0" />
              )}
              <div>
                <div className={`font-semibold text-sm ${step.completed ? "line-through text-muted-foreground" : ""}`}>
                  {step.title} ({step.minutes} min)
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">{step.description}</p>
              </div>
            </button>

            <Link
              href={routeForMode(step.mode)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-500/15 text-indigo-400 text-xs font-medium hover:bg-indigo-500/25"
            >
              Practice <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ))}
      </div>

      <form onSubmit={runAssessment} className="rounded-xl border border-border bg-card p-5 space-y-3">
        <h2 className="text-base font-semibold flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-amber-400" /> Quick Initial English Assessment (Informal CEFR Estimate)
        </h2>
        <p className="text-xs text-muted-foreground">
          Write 3–5 sentences introducing yourself and your software engineering work to estimate your starting level.
        </p>
        <textarea
          rows={3}
          value={introSample}
          onChange={(e) => setIntroSample(e.target.value)}
          placeholder="Hi, I am a software developer working with React and Node.js..."
          className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
        />
        <button
          type="submit"
          disabled={assessing}
          className="px-4 py-2 rounded-lg bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-semibold"
        >
          {assessing ? "Evaluating..." : "Evaluate My Level"}
        </button>

        {assessment && (
          <div className="p-3 rounded-lg bg-muted/50 text-xs space-y-1">
            <div className="font-semibold text-indigo-400">
              Informal Estimated Level: {assessment.estimated_cefr}
            </div>
            <p className="text-muted-foreground">{assessment.disclaimer}</p>
          </div>
        )}
      </form>
    </div>
  );
}
