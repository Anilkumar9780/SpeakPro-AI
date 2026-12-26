"use client";

import { backendFetch } from "@/lib/api";

import React, { useState } from "react";
import { Sparkles, Volume2 } from "lucide-react";
import { AccessibleDiff, DiffToken } from "@/components/AccessibleDiff";
import { API_BASE, apiFetch } from "@/lib/api";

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

export default function GrammarPage() {
  const [sentence, setSentence] = useState("I am working in React from three years.");
  const [includeHindi, setIncludeHindi] = useState(true);
  const [result, setResult] = useState<GrammarResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const analyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sentence.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<GrammarResult>("/api/grammar/analyze", {
        method: "POST",
        body: JSON.stringify({ sentence, include_hindi: includeHindi }),
      });
      setResult(res);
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
      const url = URL.createObjectURL(blob);
      new Audio(url).play().catch(() => {});
    } catch {
      // ignore
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Grammar Correction Engine</h1>
        <p className="text-sm text-muted-foreground">
          Analyze tenses, articles, prepositions, word order, and get professional rewrites with Hindi explanations
        </p>
      </div>

      <form onSubmit={analyze} className="rounded-xl border border-border bg-card p-5 space-y-4">
        <textarea
          rows={3}
          value={sentence}
          onChange={(e) => setSentence(e.target.value)}
          placeholder="Type any English sentence to analyze..."
          className="w-full px-3.5 py-2.5 rounded-lg bg-background border border-border text-sm"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={includeHindi}
              onChange={(e) => setIncludeHindi(e.target.checked)}
            />
            Include Hindi explanation (हिंदी में समझाएं)
          </label>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-indigo-500 hover:bg-indigo-600 text-white text-sm font-medium disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" /> {loading ? "Analyzing..." : "Analyze Grammar"}
          </button>
        </div>
        {error && <p className="text-xs text-rose-400">{error}</p>}
      </form>

      {result && (
        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-wider font-semibold px-2.5 py-1 rounded bg-indigo-500/15 text-indigo-400">
              {result.category}
            </span>
            <span className={`text-xs font-medium ${result.has_errors ? "text-amber-400" : "text-emerald-400"}`}>
              {result.has_errors ? "Improvements suggested" : "Grammatically solid!"}
            </span>
          </div>

          <div className="space-y-1">
            <div className="text-xs text-muted-foreground">Accessible Comparison (Strikethrough = Remove, Underline = Add)</div>
            <AccessibleDiff tokens={result.diff_tokens} />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-3.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-emerald-400">Corrected</span>
                <button
                  onClick={() => playCorrected(result.corrected)}
                  className="text-xs text-emerald-400 hover:underline inline-flex items-center gap-1"
                >
                  <Volume2 className="h-3.5 w-3.5" /> Listen
                </button>
              </div>
              <p className="text-sm font-medium">{result.corrected}</p>
            </div>

            <div className="p-3.5 rounded-lg bg-indigo-500/10 border border-indigo-500/25 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-indigo-400">Professional Version</span>
                <button
                  onClick={() => playCorrected(result.professional)}
                  className="text-xs text-indigo-400 hover:underline inline-flex items-center gap-1"
                >
                  <Volume2 className="h-3.5 w-3.5" /> Listen
                </button>
              </div>
              <p className="text-sm font-medium">{result.professional}</p>
            </div>
          </div>

          {result.explanation_en && (
            <div className="text-sm">
              <span className="font-semibold">Explanation: </span>
              <span className="text-muted-foreground">{result.explanation_en}</span>
            </div>
          )}

          {result.explanation_hi && (
            <div className="p-3 rounded-lg bg-muted/60 text-sm">
              <span className="font-semibold">Hindi Explanation: </span>
              <span>{result.explanation_hi}</span>
            </div>
          )}

          {result.practice_prompt && (
            <div className="text-xs text-indigo-400 font-medium">
              Practice: {result.practice_prompt}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
