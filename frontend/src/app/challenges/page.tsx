"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Lightbulb,
  Loader2,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Send,
  Star,
  Target,
  Trophy,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

const PROMPTS = [
  {
    title: "Describe Your Dream Job",
    detail:
      "Talk about your dream job, what you will do, and why you are passionate about it.",
  },
  {
    title: "Explain Automated Testing",
    detail:
      "Explain why automated testing saves time in production to a teammate.",
  },
  {
    title: "A Difficult Bug You Fixed",
    detail:
      "Describe a challenging bug you fixed recently and what you learned from it.",
  },
  {
    title: "Why Should We Hire You?",
    detail:
      "Explain in 60 seconds why a remote international team should hire you.",
  },
  {
    title: "REST vs WebSockets",
    detail:
      "Explain REST vs WebSockets simply to a non-technical product manager.",
  },
];

interface ChallengeAttempt {
  prompt: string;
  wpm: number;
  fillers: number;
  diversity: number;
  time: string;
}

export default function ChallengesPage() {
  const [promptIdx, setPromptIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(60);
  const [running, setRunning] = useState(false);
  const [responseText, setResponseText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [completedIdx, setCompletedIdx] = useState<number[]>([]);
  const [attempts, setAttempts] = useState<ChallengeAttempt[]>([]);
  const [result, setResult] = useState<{
    reply: string;
    fluency: {
      wpm: number;
      filler_count: number;
      vocab_diversity: number;
      suggestions: string[];
    };
  } | null>(null);

  useEffect(() => {
    if (!running || secondsLeft <= 0) {
      if (secondsLeft <= 0) setRunning(false);
      return;
    }
    const t = setInterval(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [running, secondsLeft]);

  const submitChallenge = async () => {
    if (!responseText.trim() || submitting) return;
    setRunning(false);
    setSubmitting(true);
    try {
      const elapsed = Math.max(5, 60 - secondsLeft);
      const res = await apiFetch<NonNullable<typeof result>>("/api/chat/turn", {
        method: "POST",
        body: JSON.stringify({
          message: responseText,
          mode: "confidence",
          topic: PROMPTS[promptIdx].title,
          correction_mode: "instant",
          duration_seconds: elapsed,
        }),
      });
      setResult(res);
      setCompletedIdx((prev) =>
        prev.includes(promptIdx) ? prev : [...prev, promptIdx],
      );
      setAttempts((prev) => [
        {
          prompt: PROMPTS[promptIdx].title,
          wpm: res.fluency.wpm,
          fillers: res.fluency.filler_count,
          diversity: res.fluency.vocab_diversity,
          time: new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
        },
        ...prev.slice(0, 4),
      ]);
    } finally {
      setSubmitting(false);
    }
  };

  const resetNext = () => {
    setRunning(false);
    setSecondsLeft(60);
    setPromptIdx((i) => (i + 1) % PROMPTS.length);
    setResponseText("");
    setResult(null);
  };

  const activePrompt = PROMPTS[promptIdx];
  const timerPct = Math.round((secondsLeft / 60) * 100);
  const progressPct = Math.round((completedIdx.length / PROMPTS.length) * 100);

  return (
    <main className="mx-auto max-w-7xl space-y-5 p-4 md:p-6">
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
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
            Take on the Challenge
          </span>
          <h1 className="text-3xl font-extrabold tracking-tight text-white md:text-[2.5rem] leading-tight">
            English{" "}
            <span className="bg-gradient-to-r from-violet-400 via-indigo-400 to-sky-400 bg-clip-text text-transparent">
              Challenges
            </span>
          </h1>
          <p className="text-xs text-slate-300 sm:text-sm">
            Test your skills with 60-second impromptu speaking challenges and get instant fluency feedback.
          </p>
        </div>
      </header>

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* Left: One-Minute Confidence Challenge */}
        <section className="space-y-5 rounded-2xl border border-violet-500/25 bg-[#10142f]/90 p-5 md:p-6 shadow-xl lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-violet-600 to-indigo-500 text-white shadow-[0_0_20px_rgba(124,58,237,0.45)]">
                <Target className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white md:text-lg">
                  One-Minute Confidence Challenge
                </h2>
                <p className="text-xs text-slate-400">
                  Speak for 60 seconds on the topic below and get instant AI feedback.
                </p>
              </div>
            </div>

            <span className="rounded-full border border-violet-400/30 bg-violet-500/15 px-3 py-1 text-xs font-bold text-violet-200">
              {promptIdx + 1} / {PROMPTS.length}
            </span>
          </div>

          {/* Topic + Countdown Ring */}
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-violet-500/20 bg-[#0b0f26]/80 p-5 sm:flex-row sm:items-center">
            <div className="space-y-1.5">
              <span className="inline-block rounded-md bg-violet-600/30 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-violet-200">
                Topic
              </span>
              <h3 className="text-xl font-extrabold text-white">
                {activePrompt.title}
              </h3>
              <p className="text-xs leading-relaxed text-slate-400">
                {activePrompt.detail}
              </p>
            </div>

            <div
              className="grid h-24 w-24 shrink-0 place-items-center rounded-full p-2"
              style={{
                background: `conic-gradient(#38bdf8 ${timerPct}%, #8b5cf6 ${timerPct}%, rgba(255,255,255,0.08) 0)`,
              }}
            >
              <div className="grid h-full w-full place-items-center rounded-full bg-[#0b0f26] text-center">
                <div>
                  <div className="font-mono text-xl font-extrabold text-white">
                    {secondsLeft}s
                  </div>
                  <div className="text-[9px] text-slate-400">Time Left</div>
                </div>
              </div>
            </div>
          </div>

          {/* Waveform + Start Button */}
          <div className="flex flex-col items-center gap-4 rounded-2xl border border-white/10 bg-[#0b0f26]/60 p-6">
            <div className="flex items-center gap-4">
              <div className="hidden h-8 items-center gap-1 sm:flex" aria-hidden>
                {Array.from({ length: 12 }, (_, i) => (
                  <span
                    key={i}
                    className={`w-1 rounded-full bg-gradient-to-t from-violet-500 to-sky-400 ${
                      running ? "animate-pulse" : "opacity-50"
                    }`}
                    style={{ height: `${10 + Math.round(Math.abs(Math.sin(i * 0.7)) * 18)}px` }}
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={() => setRunning((r) => !r)}
                className={`grid h-16 w-16 place-items-center rounded-full text-white transition hover:scale-105 ${
                  running
                    ? "bg-gradient-to-br from-rose-600 to-pink-500 shadow-[0_0_28px_rgba(244,63,94,0.55)] ring-4 ring-rose-500/25"
                    : "bg-gradient-to-br from-violet-600 to-indigo-500 shadow-[0_0_28px_rgba(124,58,237,0.55)] ring-4 ring-violet-500/25"
                }`}
              >
                {running ? (
                  <Pause className="h-7 w-7 fill-white" />
                ) : (
                  <Mic className="h-7 w-7" />
                )}
              </button>

              <div className="hidden h-8 items-center gap-1 sm:flex" aria-hidden>
                {Array.from({ length: 12 }, (_, i) => (
                  <span
                    key={i}
                    className={`w-1 rounded-full bg-gradient-to-t from-sky-400 to-violet-500 ${
                      running ? "animate-pulse" : "opacity-50"
                    }`}
                    style={{ height: `${10 + Math.round(Math.abs(Math.cos(i * 0.7)) * 18)}px` }}
                  />
                ))}
              </div>
            </div>

            <div className="text-center">
              <div className="text-sm font-bold text-white">
                {running ? "Timer Running — Speak Aloud!" : "Click to Start Timer"}
              </div>
              <p className="text-xs text-slate-400">
                Or open{" "}
                <Link href="/voice" className="text-violet-300 hover:underline">
                  AI Voice Coach
                </Link>{" "}
                for full voice conversation
              </p>
            </div>
          </div>

          {/* Response Input */}
          <div className="space-y-3">
            <textarea
              rows={4}
              value={responseText}
              onChange={(e) => setResponseText(e.target.value)}
              placeholder="Speak aloud and write your response here to receive real fluency & WPM feedback..."
              className="w-full rounded-xl border border-white/10 bg-[#0b0f26]/90 p-3.5 text-sm text-white placeholder:text-slate-500 outline-none focus:border-violet-400"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={resetNext}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Next Prompt
              </button>
              <button
                type="button"
                disabled={submitting || !responseText.trim()}
                onClick={() => void submitChallenge()}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-5 py-2.5 text-xs font-semibold text-white shadow-[0_0_20px_rgba(124,58,237,0.45)] hover:brightness-110 disabled:opacity-45"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                Get Fluency Feedback
              </button>
            </div>
          </div>

          {/* Real Feedback */}
          {result && (
            <div className="space-y-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs">
              <h3 className="font-bold text-emerald-300">
                Coach Feedback &amp; Fluency Indicators
              </h3>
              <p className="text-sm text-white leading-relaxed">{result.reply}</p>
              <div className="flex flex-wrap gap-3 text-slate-300">
                <span className="rounded-full bg-white/10 px-2.5 py-0.5">
                  Pace: <strong>{result.fluency.wpm} WPM</strong>
                </span>
                <span className="rounded-full bg-white/10 px-2.5 py-0.5">
                  Fillers: <strong>{result.fluency.filler_count}</strong>
                </span>
                <span className="rounded-full bg-white/10 px-2.5 py-0.5">
                  Diversity: <strong>{result.fluency.vocab_diversity}</strong>
                </span>
              </div>
              {result.fluency.suggestions.length > 0 && (
                <ul className="list-disc list-inside space-y-1 text-emerald-200">
                  {result.fluency.suggestions.map((s, idx) => (
                    <li key={idx}>{s}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Tips for Success */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-white/10 bg-[#0b0f26]/70 px-4 py-3 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5 font-bold text-amber-300">
              <Lightbulb className="h-3.5 w-3.5" /> Tips for Success:
            </span>
            {["Speak for the full 60 seconds", "Use simple and clear English", "Be confident!"].map(
              (tip) => (
                <span key={tip} className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  {tip}
                </span>
              ),
            )}
          </div>
        </section>

        {/* Right Rail: Challenge Progress + Session Attempts */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="space-y-4 rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-5 shadow-lg">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                <BarChart3 className="h-4 w-4 text-violet-400" />
                Your Challenge Progress
              </h3>
              <Link
                href="/reports"
                className="inline-flex items-center gap-1 text-xs font-medium text-violet-300 hover:text-white"
              >
                View Details <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            <div className="flex items-center gap-4">
              <div
                className="grid h-24 w-24 shrink-0 place-items-center rounded-full p-2"
                style={{
                  background: `conic-gradient(#38bdf8 ${progressPct}%, #8b5cf6 ${progressPct}%, rgba(255,255,255,0.08) 0)`,
                }}
              >
                <div className="grid h-full w-full place-items-center rounded-full bg-[#10142f] text-center">
                  <div>
                    <div className="text-lg font-extrabold text-white">
                      {progressPct}%
                    </div>
                    <div className="text-[9px] text-slate-400">Completed</div>
                  </div>
                </div>
              </div>
              <div className="space-y-1.5 text-xs">
                <div className="font-bold text-white">
                  {completedIdx.length} / {PROMPTS.length} Challenges
                </div>
                <div className="flex items-center gap-1.5 text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" /> {completedIdx.length} Completed
                </div>
                <div className="flex items-center gap-1.5 text-violet-300">
                  <Play className="h-3.5 w-3.5" /> {PROMPTS.length - completedIdx.length} Pending
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-3 rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-5 shadow-lg">
            <h3 className="flex items-center gap-2 text-sm font-bold text-white">
              <Trophy className="h-4 w-4 text-amber-400" />
              Recent Attempts
            </h3>
            {attempts.length === 0 ? (
              <p className="rounded-xl border border-white/10 bg-[#0b0f26]/70 p-4 text-xs text-slate-400">
                Complete a 60-second challenge to record your real WPM and fluency metrics here.
              </p>
            ) : (
              <div className="space-y-2 text-xs">
                {attempts.map((a, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0b0f26]/75 p-3"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-white">{a.prompt}</div>
                      <div className="text-[10px] text-slate-400">{a.time}</div>
                    </div>
                    <span className="shrink-0 rounded-full bg-violet-500/20 px-2.5 py-0.5 font-mono font-bold text-violet-200">
                      {a.wpm} WPM
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}
