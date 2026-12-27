"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Briefcase,
  CalendarCheck,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  MessageSquare,
  Mic,
  RefreshCw,
  Sparkles,
  Target,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

interface DailyStep {
  id: string;
  title: string;
  minutes: number;
  mode: string;
  completed: boolean;
  description: string;
}

const STEP_META: Record<
  string,
  { Icon: React.ElementType; tile: string; href: string }
> = {
  warmup: {
    Icon: Mic,
    tile: "from-violet-600 to-indigo-500 text-white",
    href: "/voice",
  },
  pronunciation: {
    Icon: MessageSquare,
    tile: "from-sky-500 to-cyan-500 text-white",
    href: "/pronunciation",
  },
  vocabulary: {
    Icon: BookOpen,
    tile: "from-emerald-500 to-teal-500 text-white",
    href: "/vocabulary",
  },
  professional: {
    Icon: Briefcase,
    tile: "from-amber-500 to-orange-500 text-white",
    href: "/ai-interview/setup",
  },
  mistakes: {
    Icon: RefreshCw,
    tile: "from-fuchsia-500 to-violet-600 text-white",
    href: "/mistakes",
  },
};

function routeForMode(mode: string): string {
  if (mode === "pronunciation") return "/pronunciation";
  if (mode === "vocabulary") return "/vocabulary";
  if (mode === "mistakes") return "/mistakes";
  if (mode === "professional") return "/ai-interview/setup";
  return "/voice";
}

function buildCustomPlan(goal: string): DailyStep[] {
  const g = goal.trim();
  const low = g.toLowerCase();
  const isInterview = /interview|react|system|coding|backend|frontend|full.?stack|dsa/.test(low);
  const isPron = /accent|pronunc|clarity|fluent|speaking/.test(low);
  return [
    {
      id: "custom-1",
      title: isPron ? "Clarity & Pronunciation Warm-up" : "Focused Speaking Warm-up",
      minutes: 5,
      mode: isPron ? "pronunciation" : "warmup",
      completed: false,
      description: `Speak freely about "${g}" for 5 minutes to build instant confidence.`,
    },
    {
      id: "custom-2",
      title: "Key Vocabulary & Phrasing",
      minutes: 5,
      mode: "vocabulary",
      completed: false,
      description: `Practice crisp professional phrases and technical vocabulary for ${g}.`,
    },
    {
      id: "custom-3",
      title: isInterview ? "Simulated Role-Specific Interview" : "Deep Communication Drill",
      minutes: 15,
      mode: isInterview ? "professional" : "warmup",
      completed: false,
      description: isInterview
        ? `Answer realistic questions tailored to "${g}" with live voice coaching.`
        : `Hold a realistic 15-minute conversation practicing "${g}".`,
    },
    {
      id: "custom-4",
      title: "Corrections & Self-Review",
      minutes: 5,
      mode: "mistakes",
      completed: false,
      description: "Review grammar corrections and repeat improved sentences aloud.",
    },
  ];
}

export default function DailyPracticePage() {
  const [steps, setSteps] = useState<DailyStep[]>([]);
  const [speakingMinutes, setSpeakingMinutes] = useState(0);
  const [customGoal, setCustomGoal] = useState("");
  const [customPlan, setCustomPlan] = useState<DailyStep[] | null>(null);
  const [generating, setGenerating] = useState(false);

  const [showAssessment, setShowAssessment] = useState(false);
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
        setSteps(d.steps || []);
        setSpeakingMinutes(d.speaking_minutes || 0);
      })
      .catch(() => { });
  }, []);

  const toggleStep = async (id: string) => {
    if (id.startsWith("custom-")) {
      setCustomPlan((prev) =>
        prev ? prev.map((s) => (s.id === id ? { ...s, completed: !s.completed } : s)) : prev,
      );
      return;
    }
    try {
      const res = await apiFetch<{ steps: DailyStep[] }>(`/api/daily-plan/${id}/toggle`, {
        method: "POST",
      });
      setSteps(res.steps);
    } catch {
      // ignore
    }
  };

  const handleGeneratePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customGoal.trim()) return;
    setGenerating(true);
    try {
      setCustomPlan(buildCustomPlan(customGoal));
    } finally {
      setGenerating(false);
    }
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

  const activeSteps = customPlan ?? steps;
  const totalMinutes = activeSteps.reduce((acc, s) => acc + (s.minutes || 0), 0) || 30;
  const completedCount = activeSteps.filter((s) => s.completed).length;

  return (
    <main className="space-y-3 p-0 md:p-0">
      {/* Top Hero Banner */}
      <header className="relative overflow-hidden rounded-3xl border border-violet-500/25 bg-[#0c1029] p-6 md:p-7 shadow-2xl">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-20 -left-12 h-60 w-60 rounded-full bg-violet-600/25 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute right-0 top-0 h-full w-1/2 bg-gradient-to-l from-indigo-900/35 to-transparent"
        />
        <div className="pointer-events-none absolute inset-0 hidden lg:block">
          <img
            src="/interview-hero-robot.jpg"
            alt=""
            className="h-full w-full object-cover object-right opacity-90"
            style={{
              maskImage:
                "linear-gradient(to left, rgba(0,0,0,1) 38%, rgba(0,0,0,0.45) 56%, rgba(0,0,0,0) 70%)",
              WebkitMaskImage:
                "linear-gradient(to left, rgba(0,0,0,1) 38%, rgba(0,0,0,0.45) 56%, rgba(0,0,0,0) 70%)",
            }}
          />
        </div>

        <div className="relative z-10 max-w-2xl space-y-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/30 bg-violet-500/15 px-3 py-1 text-xs font-medium text-violet-200">
            <CalendarCheck className="h-3.5 w-3.5 text-amber-400" />
            Your Daily Growth Plan
          </span>
          <h1 className="text-3xl font-extrabold tracking-tight text-white md:text-[2.5rem] leading-tight">
            Daily 30-Minute{" "}
            <span className="bg-gradient-to-r from-violet-400 via-indigo-400 to-sky-400 bg-clip-text text-transparent">
              Practice Plan
            </span>
          </h1>
          <p className="text-xs text-slate-300 sm:text-sm">
            Structured daily routine • Today&apos;s speaking time:{" "}
            <span className="font-semibold text-white">{speakingMinutes} min</span>
          </p>
        </div>
      </header>

      {/* Main 2-Column Plan & Summary */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* Left: Practice Exercise Cards */}
        <section className="space-y-3 lg:col-span-8">
          {customPlan && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-400/35 bg-violet-500/15 px-4 py-2 text-xs text-violet-200">
              <span>
                Showing custom AI plan for: <strong>{customGoal}</strong>
              </span>
              <button
                type="button"
                onClick={() => setCustomPlan(null)}
                className="font-semibold underline hover:text-white"
              >
                Reset to default plan
              </button>
            </div>
          )}

          {activeSteps.map((step, idx) => {
            const meta = STEP_META[step.mode] || STEP_META[step.id] || STEP_META.warmup;
            const Icon = meta.Icon;
            return (
              <article
                key={step.id}
                className={`flex flex-col gap-4 rounded-2xl border p-4 shadow-lg transition sm:flex-row sm:items-center sm:justify-between ${step.completed || idx === 0
                    ? "border-violet-400/50 bg-[#13183b]/95 shadow-[0_0_24px_rgba(124,58,237,0.2)]"
                    : "border-violet-500/20 bg-[#10142f]/90 hover:border-violet-400/40"
                  }`}
              >
                <div className="flex min-w-0 items-center gap-4">
                  <div
                    className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-gradient-to-br shadow-md ${meta.tile}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <h2 className="truncate text-sm font-bold text-white">
                      {step.title} ({step.minutes} min)
                    </h2>
                    <p className="text-xs leading-relaxed text-slate-400">
                      {step.description}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-3">
                  <span className="inline-flex items-center gap-1 text-xs text-slate-300">
                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                    {step.minutes} min
                  </span>
                  <button
                    type="button"
                    onClick={() => void toggleStep(step.id)}
                    className={`inline-flex items-center gap-1 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${step.completed
                        ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-300"
                        : "border-violet-400/35 bg-violet-600/25 text-violet-100 hover:bg-violet-600/40"
                      }`}
                  >
                    {step.completed ? (
                      <>
                        Done <Check className="h-3.5 w-3.5" />
                      </>
                    ) : (
                      "Select"
                    )}
                  </button>
                  <Link
                    href={routeForMode(step.mode)}
                    className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-3 py-2 text-xs font-semibold text-white shadow-[0_0_14px_rgba(124,58,237,0.35)] hover:brightness-110"
                  >
                    Start <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </article>
            );
          })}
        </section>

        {/* Right: Today's Plan Summary */}
        <aside className="rounded-2xl border border-violet-500/25 bg-[#10142f]/90 p-5 shadow-xl lg:col-span-4 space-y-5">
          <div className="space-y-1 text-center">
            <div className="inline-flex items-center gap-1.5 text-sm font-bold text-white">
              <BarChart3 className="h-4 w-4 text-violet-400" />
              Today&apos;s Plan
            </div>
            <div className="pt-2 text-4xl font-extrabold text-white">
              {totalMinutes} min
            </div>
            <p className="text-xs text-slate-400">
              Total Practice Time • {completedCount} / {activeSteps.length} completed
            </p>
          </div>

          <ul className="space-y-2.5 border-t border-white/10 pt-4 text-xs">
            {activeSteps.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-2">
                <span className="inline-flex min-w-0 items-center gap-2 text-slate-200">
                  <CheckCircle2
                    className={`h-4 w-4 shrink-0 ${s.completed ? "text-emerald-400" : "text-slate-600"
                      }`}
                  />
                  <span className="truncate">{s.title}</span>
                </span>
                <span className="shrink-0 font-mono text-[11px] text-slate-400">
                  ({s.minutes} min)
                </span>
              </li>
            ))}
          </ul>

          <div className="relative overflow-hidden rounded-xl border border-violet-500/20 bg-[#151a3c]/80 p-4">
            <div className="flex items-start gap-2.5">
              <Target className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" />
              <div className="space-y-0.5">
                <div className="text-xs font-bold text-white">Goal</div>
                <p className="text-[11px] text-slate-400">
                  Improve fluency, accuracy and confidence every single day!
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowAssessment((v) => !v)}
            className="w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-violet-200 hover:bg-white/10"
          >
            {showAssessment ? "Hide Level Assessment" : "Quick English Level Check (CEFR)"}
          </button>
        </aside>
      </div>

      {/* Create Your Own Practice Plan with AI */}
      <section className="relative overflow-hidden rounded-2xl border border-violet-500/30 bg-gradient-to-r from-[#1a1444] via-[#10142f] to-[#0f1735] p-5 md:p-6 shadow-xl">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <img
            src="/interview-hero-robot.jpg"
            alt="AI Practice Planner"
            className="hidden h-28 w-28 shrink-0 rounded-2xl border border-violet-500/25 object-cover object-[76%_center] sm:block"
          />

          <div className="min-w-0 flex-1 space-y-3">
            <div className="space-y-1">
              <h2 className="flex items-center gap-2 text-base font-bold text-white md:text-lg">
                <Sparkles className="h-4 w-4 text-violet-400" />
                Create Your Own Practice Plan with AI
              </h2>
              <p className="text-xs text-slate-300">
                Tell us your focus (e.g. React interviews, English speaking, or coding), and we&apos;ll create a personalized 30-minute plan for you.
              </p>
            </div>

            <form
              onSubmit={handleGeneratePlan}
              className="flex flex-col gap-2.5 sm:flex-row"
            >
              <input
                value={customGoal}
                onChange={(e) => setCustomGoal(e.target.value)}
                placeholder="e.g. Focus on React interview questions and improve my technical communication..."
                className="flex-1 rounded-xl border border-white/15 bg-[#0b0f26]/90 px-4 py-2.5 text-xs text-white placeholder:text-slate-500 outline-none focus:border-violet-400 sm:text-sm"
              />
              <button
                type="submit"
                disabled={generating || !customGoal.trim()}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-5 py-2.5 text-xs font-semibold text-white shadow-[0_0_22px_rgba(124,58,237,0.45)] transition hover:brightness-110 disabled:opacity-45"
              >
                {generating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                Generate Plan
              </button>
            </form>
          </div>
        </div>
      </section>

      {/* Collapsible CEFR Assessment */}
      {showAssessment && (
        <form
          onSubmit={runAssessment}
          className="space-y-3 rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-5 shadow-lg"
        >
          <h3 className="flex items-center gap-2 text-sm font-bold text-white">
            <Sparkles className="h-4 w-4 text-amber-400" />
            Quick Initial English Assessment (Informal CEFR Estimate)
          </h3>
          <p className="text-xs text-slate-400">
            Write 3–5 sentences introducing yourself and your software engineering work to estimate your starting level.
          </p>
          <textarea
            rows={3}
            value={introSample}
            onChange={(e) => setIntroSample(e.target.value)}
            placeholder="Hi, I am a software developer working with React and Node.js..."
            className="w-full rounded-xl border border-white/15 bg-[#0b0f26] px-3 py-2 text-sm text-white outline-none focus:border-violet-400"
          />
          <button
            type="submit"
            disabled={assessing}
            className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
          >
            {assessing ? "Evaluating..." : "Evaluate My Level"}
          </button>

          {assessment && (
            <div className="space-y-1 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-xs">
              <div className="font-semibold text-emerald-300">
                Informal Estimated Level: {assessment.estimated_cefr}
              </div>
              <p className="text-slate-300">{assessment.disclaimer}</p>
            </div>
          )}
        </form>
      )}
    </main>
  );
}
