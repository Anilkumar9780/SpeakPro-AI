"use client";

import React, { useEffect, useState } from "react";
import { Flame, Play, RotateCcw, Send } from "lucide-react";
import { apiFetch } from "@/lib/api";

const PROMPTS = [
  "Explain why automated testing saves time in production.",
  "Describe a difficult bug you fixed recently and what you learned.",
  "Why should a remote international team hire you?",
  "Explain REST vs WebSockets to a non-technical product manager.",
];

export default function ChallengesPage() {
  const [promptIdx, setPromptIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(60);
  const [running, setRunning] = useState(false);
  const [responseText, setResponseText] = useState("");
  const [result, setResult] = useState<{
    reply: string;
    fluency: { wpm: number; filler_count: number; vocab_diversity: number; suggestions: string[] };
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
    if (!responseText.trim()) return;
    setRunning(false);
    const elapsed = Math.max(5, 60 - secondsLeft);
    const res = await apiFetch<typeof result>("/api/chat/turn", {
      method: "POST",
      body: JSON.stringify({
        message: responseText,
        mode: "confidence",
        topic: PROMPTS[promptIdx],
        correction_mode: "instant",
        duration_seconds: elapsed,
      }),
    });
    setResult(res);
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">One-Minute Confidence Challenges</h1>
        <p className="text-sm text-muted-foreground">
          Overcome hesitation by thinking and expressing ideas directly in English under a 60-second timer
        </p>
      </div>

      <div className="rounded-xl border border-border bg-card p-6 space-y-4">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400">
            <Flame className="h-4 w-4" /> Impromptu Prompt #{promptIdx + 1}
          </span>
          <span className="font-mono text-xl font-bold text-indigo-400">{secondsLeft}s</span>
        </div>

        <p className="text-lg font-medium">{PROMPTS[promptIdx]}</p>

        <div className="flex gap-2">
          <button
            onClick={() => setRunning(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold"
          >
            <Play className="h-3.5 w-3.5" /> Start 60s Timer
          </button>
          <button
            onClick={() => {
              setRunning(false);
              setSecondsLeft(60);
              setPromptIdx((i) => (i + 1) % PROMPTS.length);
              setResult(null);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border text-xs"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Next Prompt
          </button>
        </div>

        <textarea
          rows={5}
          value={responseText}
          onChange={(e) => setResponseText(e.target.value)}
          placeholder="Speak aloud and type your response here (or use AI Voice Coach in Confidence mode)..."
          className="w-full px-3.5 py-2.5 rounded-lg bg-background border border-border text-sm"
        />

        <button
          onClick={submitChallenge}
          className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-indigo-500 hover:bg-indigo-600 text-white text-sm font-medium"
        >
          <Send className="h-4 w-4" /> Get Fluency Feedback
        </button>
      </div>

      {result && (
        <div className="rounded-xl border border-border bg-card p-5 space-y-3">
          <h2 className="text-sm font-semibold">Coach Feedback & Fluency Indicators</h2>
          <p className="text-sm">{result.reply}</p>
          <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
            <span>Pace: {result.fluency.wpm} WPM</span>
            <span>Fillers: {result.fluency.filler_count}</span>
            <span>Vocabulary Diversity: {result.fluency.vocab_diversity}</span>
          </div>
          <ul className="list-disc list-inside text-xs text-emerald-400 space-y-1">
            {result.fluency.suggestions.map((s, idx) => (
              <li key={idx}>{s}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
