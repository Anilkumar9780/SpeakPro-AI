"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Lightbulb,
  Loader2,
  PenLine,
  RefreshCw,
  Sparkles,
  Star,
  Volume2,
  XCircle,
} from "lucide-react";
import { AccessibleDiff, DiffToken } from "@/components/AccessibleDiff";
import { API_BASE, apiFetch, backendFetch } from "@/lib/api";

interface GrammarResult {
  has_errors: boolean;
  original: string;
  corrected: string;
  professional: string;
  category: string;
  explanation_en: string;
  explanation_hi: string;
  practice_prompt: string;
  diff_tokens: DiffToken[];
}

const EXAMPLES = [
  "I am working in React from three years.",
  "Yesterday I have completed the API integration.",
  "He do not understand the database schema properly.",
  "I am looking forward to meet with your team.",
];

export default function GrammarPage() {
  const [sentence, setSentence] = useState("I am working in React from three years.");
  const [includeHindi, setIncludeHindi] = useState(true);
  const [result, setResult] = useState<GrammarResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<GrammarResult[]>([]);

  const analyze = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!sentence.trim()) return;
    setLoading(true);
    setError(null);
    setCopied(false);
    try {
      const res = await apiFetch<GrammarResult>("/api/grammar/analyze", {
        method: "POST",
        body: JSON.stringify({ sentence, include_hindi: includeHindi }),
      });
      setResult(res);
      setHistory((prev) => [res, ...prev.slice(0, 9)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analysis failed");
    } finally {
      setLoading(false);
    }
  };

  const playCorrected = async (text: string) => {
    try {
      const res = await backendFetch(`${API_BASE}/api/tts/speak`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, speed: 0.95 }),
      });
      const blob = await res.blob();
      new Audio(URL.createObjectURL(blob)).play().catch(() => { });
    } catch {
      // ignore
    }
  };

  const copyCorrected = async () => {
    if (!result?.corrected) return;
    try {
      await navigator.clipboard.writeText(result.corrected);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const cleanCount = history.filter((h) => !h.has_errors).length;
  const accuracyPct = history.length
    ? Math.round((cleanCount / history.length) * 100)
    : null;

  const categoryCounts = history.reduce<Record<string, number>>((acc, h) => {
    if (h.has_errors && h.category) {
      acc[h.category] = (acc[h.category] || 0) + 1;
    }
    return acc;
  }, {});

  return (
    <main className="mx-auto max-w-7xl space-y-3 p-0 md:p-0">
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
            AI Grammar Assistant
          </span>
          <h1 className="text-3xl font-extrabold tracking-tight text-white md:text-[2.5rem] leading-tight">
            Grammar Correction{" "}
            <span className="bg-gradient-to-r from-violet-400 via-indigo-400 to-sky-400 bg-clip-text text-transparent">
              Engine
            </span>
          </h1>
          <p className="text-xs text-slate-300 sm:text-sm">
            Fix your mistakes, learn the rules, and write clearer, more professional English with optional Hindi explanations.
          </p>
        </div>
      </header>

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* Left: Input & Correction Result */}
        <div className="space-y-5 lg:col-span-8">
          <form
            onSubmit={analyze}
            className="space-y-4 rounded-2xl border border-violet-500/25 bg-[#10142f]/90 p-5 md:p-6 shadow-xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <PenLine className="h-4 w-4 text-violet-400" />
                Enter Your Text
              </div>
              <select
                aria-label="Load example sentence"
                value=""
                onChange={(e) => {
                  if (e.target.value) setSentence(e.target.value);
                }}
                className="rounded-xl border border-white/10 bg-[#0b0f26] px-3 py-1.5 text-xs text-slate-200 outline-none focus:border-violet-400"
              >
                <option value="">Examples</option>
                {EXAMPLES.map((ex, i) => (
                  <option key={i} value={ex}>
                    {ex.slice(0, 42)}…
                  </option>
                ))}
              </select>
            </div>

            <div className="relative">
              <textarea
                rows={4}
                maxLength={2000}
                value={sentence}
                onChange={(e) => setSentence(e.target.value)}
                placeholder="Type any English sentence to analyze..."
                className="w-full rounded-xl border border-white/10 bg-[#0b0f26]/90 p-4 pb-8 text-sm text-white placeholder:text-slate-500 outline-none focus:border-violet-400"
              />
              <span className="absolute bottom-2.5 right-3 font-mono text-[10px] text-slate-500">
                {sentence.length}/2000
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={includeHindi}
                  onChange={(e) => setIncludeHindi(e.target.checked)}
                  className="h-4 w-4 rounded accent-violet-500"
                />
                Include Hindi Explanation (हिंदी में समझाएं)
              </label>
              <button
                type="submit"
                disabled={loading || !sentence.trim()}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-5 py-2.5 text-xs font-semibold text-white shadow-[0_0_22px_rgba(124,58,237,0.45)] transition hover:brightness-110 disabled:opacity-45"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Checking...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" /> Check Grammar{" "}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            </div>

            {error && <p className="text-xs text-rose-400">{error}</p>}
          </form>

          {/* Correction Result Card */}
          {result && (
            <section className="space-y-4 rounded-2xl border border-violet-500/25 bg-[#10142f]/90 p-5 md:p-6 shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="grid h-8 w-8 place-items-center rounded-full bg-emerald-500/20 text-emerald-400">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>
                  <h2 className="text-base font-bold text-white">
                    Correction Result
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-violet-500/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-violet-200">
                    {result.category}
                  </span>
                  <span
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold ${result.has_errors
                        ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/30"
                        : "bg-sky-500/15 text-sky-300 ring-1 ring-sky-400/30"
                      }`}
                  >
                    {result.has_errors ? "Corrected" : "Looks Great!"}
                  </span>
                </div>
              </div>

              {/* Side-by-side Original vs Corrected */}
              <div className="grid grid-cols-1 items-stretch gap-3 md:grid-cols-2">
                <div className="rounded-xl border border-rose-500/25 bg-rose-500/5 p-4 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-300">
                    <XCircle className="h-4 w-4" /> Original Text
                  </div>
                  <p className="text-sm text-slate-200 leading-relaxed">
                    {result.original}
                  </p>
                </div>

                <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                      <CheckCircle2 className="h-4 w-4" /> Corrected Text
                    </span>
                    <button
                      type="button"
                      onClick={() => void playCorrected(result.corrected)}
                      title="Listen to corrected sentence"
                      className="rounded-lg bg-emerald-500/20 p-1.5 text-emerald-300 hover:bg-emerald-500/30"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="text-sm font-semibold text-white leading-relaxed">
                    {result.corrected}
                  </p>
                </div>
              </div>

              {/* Accessible Diff */}
              {result.diff_tokens?.length > 0 && (
                <div className="rounded-xl border border-white/10 bg-[#0b0f26]/70 p-3.5 text-xs space-y-1.5">
                  <div className="text-[11px] font-medium text-slate-400">
                    Detailed Comparison (Strikethrough = Remove, Underline = Add)
                  </div>
                  <AccessibleDiff tokens={result.diff_tokens} />
                </div>
              )}

              {/* Explanations */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="rounded-xl border border-white/10 bg-[#0b0f26]/70 p-4 space-y-1.5 text-xs">
                  <div className="flex items-center gap-1.5 font-bold text-amber-300">
                    <Lightbulb className="h-3.5 w-3.5" /> Explanation
                  </div>
                  <p className="leading-relaxed text-slate-300">
                    {result.explanation_en}
                  </p>
                  {includeHindi && result.explanation_hi && (
                    <p className="pt-1 text-violet-200 leading-relaxed">
                      {result.explanation_hi}
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-white/10 bg-[#0b0f26]/70 p-4 space-y-1.5 text-xs">
                  <div className="flex items-center gap-1.5 font-bold text-sky-300">
                    <BookOpen className="h-3.5 w-3.5" /> Professional Rewrite
                  </div>
                  <p className="leading-relaxed text-slate-200">
                    {result.professional}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => void copyCorrected()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-violet-400/35 bg-violet-500/15 px-4 py-2 text-xs font-semibold text-violet-100 hover:bg-violet-500/25"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" /> Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Copy Corrected Text
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSentence("");
                    setResult(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Try Another
                </button>
              </div>
            </section>
          )}
        </div>

        {/* Right Rail: Grammar Insights & Common Mistakes */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="space-y-4 rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-5 shadow-lg">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                <BarChart3 className="h-4 w-4 text-violet-400" />
                Grammar Insights
              </h3>
              <Link
                href="/mistakes"
                className="inline-flex items-center gap-1 text-xs font-medium text-violet-300 hover:text-white"
              >
                View History <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            <div className="flex items-center gap-4">
              <div
                className="grid h-24 w-24 shrink-0 place-items-center rounded-full p-2"
                style={{
                  background: `conic-gradient(#34d399 ${accuracyPct ?? 0}%, #8b5cf6 ${accuracyPct ?? 0}%, rgba(255,255,255,0.08) 0)`,
                }}
              >
                <div className="grid h-full w-full place-items-center rounded-full bg-[#10142f] text-center">
                  <div>
                    <div className="text-lg font-extrabold text-white">
                      {accuracyPct == null ? "—" : `${accuracyPct}%`}
                    </div>
                    <div className="text-[9px] text-slate-400">Clean Rate</div>
                  </div>
                </div>
              </div>
              <ul className="space-y-1.5 text-xs text-slate-200">
                {["Grammar", "Tense", "Articles", "Prepositions", "Structure"].map(
                  (label) => {
                    const hasIssue =
                      result?.has_errors &&
                      result.category.toLowerCase().includes(label.toLowerCase().slice(0, 4));
                    return (
                      <li key={label} className="flex items-center gap-2">
                        {hasIssue ? (
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                        )}
                        <span>{label}</span>
                      </li>
                    );
                  },
                )}
              </ul>
            </div>
          </div>

          <div className="space-y-4 rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-5 shadow-lg">
            <h3 className="flex items-center gap-2 text-sm font-bold text-white">
              <AlertTriangle className="h-4 w-4 text-amber-400" />
              Common Mistakes
            </h3>

            <div className="space-y-2.5 text-xs">
              {[
                { key: "tense", title: "Tense Mistakes", sub: "Present / Past / Future" },
                { key: "article", title: "Article Errors", sub: "a / an / the" },
                { key: "preposition", title: "Preposition Errors", sub: "in / on / at" },
              ].map((m) => {
                const count = Object.entries(categoryCounts).reduce(
                  (acc, [k, v]) => (k.toLowerCase().includes(m.key) ? acc + v : acc),
                  0,
                );
                return (
                  <div
                    key={m.key}
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0b0f26]/75 p-3"
                  >
                    <div>
                      <div className="font-semibold text-white">{m.title}</div>
                      <div className="text-[11px] text-slate-400">{m.sub}</div>
                    </div>
                    <span className="rounded-full bg-violet-500/25 px-2.5 py-0.5 font-mono text-[11px] font-bold text-violet-200">
                      {count}×
                    </span>
                  </div>
                );
              })}
            </div>

            <Link
              href="/mistakes"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-4 py-2.5 text-xs font-semibold text-white shadow-[0_0_18px_rgba(124,58,237,0.4)] hover:brightness-110"
            >
              <BarChart3 className="h-3.5 w-3.5" /> View Detailed Report{" "}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </aside>
      </div>
    </main>
  );
}
