"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, History, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api";

interface MistakeItem {
  id: number;
  category: string;
  original_sentence: string;
  corrected_sentence: string;
  professional_sentence: string | null;
  explanation_en: string;
  explanation_hi: string | null;
  occurrences: number;
  mastered: boolean;
}

export default function MistakesPage() {
  const [mistakes, setMistakes] = useState<MistakeItem[]>([]);

  const loadMistakes = useCallback(async () => {
    const data = await apiFetch<MistakeItem[]>("/api/mistakes");
    setMistakes(data);
  }, []);

  useEffect(() => {
    loadMistakes().catch(() => {});
  }, [loadMistakes]);

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <History className="h-6 w-6 text-indigo-400" /> Mistake History & Revision
        </h1>
        <p className="text-sm text-muted-foreground">
          Recurring grammar and phrasing mistakes captured from your conversations
        </p>
      </div>

      {mistakes.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
          No mistakes recorded yet. Practice in AI Voice Coach or Grammar Checker to populate your revision list.
        </div>
      ) : (
        <div className="space-y-3">
          {mistakes.map((m) => (
            <div key={m.id} className="rounded-xl border border-border bg-card p-4 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] uppercase tracking-wider font-semibold px-2 py-0.5 rounded bg-amber-500/15 text-amber-400">
                    {m.category}
                  </span>
                  <span className="text-xs text-muted-foreground">{m.occurrences}x seen</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={async () => {
                      await apiFetch(`/api/mistakes/${m.id}/master`, { method: "POST" });
                      await loadMistakes();
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs border ${
                      m.mastered
                        ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-400"
                        : "border-border text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> {m.mastered ? "Mastered" : "Mark Mastered"}
                  </button>
                  <button
                    onClick={async () => {
                      await apiFetch(`/api/mistakes/${m.id}`, { method: "DELETE" });
                      await loadMistakes();
                    }}
                    className="p-1.5 rounded-lg border border-border text-rose-400 hover:bg-rose-500/10"
                    title="Delete"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <p className="text-sm text-rose-400 line-through">{m.original_sentence}</p>
              <p className="text-sm text-emerald-400 font-medium">{m.corrected_sentence}</p>
              {m.professional_sentence && (
                <p className="text-xs text-indigo-400">Professional: {m.professional_sentence}</p>
              )}
              {m.explanation_en && <p className="text-xs text-muted-foreground">{m.explanation_en}</p>}
              {m.explanation_hi && <p className="text-xs p-2 rounded bg-muted/50">{m.explanation_hi}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
