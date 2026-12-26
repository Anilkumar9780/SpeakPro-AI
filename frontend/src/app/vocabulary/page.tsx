"use client";

import { backendFetch } from "@/lib/api";

import React, { useCallback, useEffect, useState } from "react";
import { Bookmark, Check, Plus, Volume2 } from "lucide-react";
import { API_BASE, apiFetch } from "@/lib/api";

interface VocabItem {
  id: number;
  word: string;
  category: string;
  hindi_meaning: string;
  english_definition: string;
  example_sentence: string;
  synonyms: string[];
  antonyms: string[];
  user_sentence: string | null;
  status: string;
  saved: boolean;
  interval_days: number;
}

export default function VocabularyPage() {
  const [items, setItems] = useState<VocabItem[]>([]);
  const [filter, setFilter] = useState<"all" | "saved" | "learned">("all");
  const [quizMode, setQuizMode] = useState(false);
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizScore, setQuizScore] = useState(0);
  const [quizAnswered, setQuizAnswered] = useState<string | null>(null);
  const [selected, setSelected] = useState<VocabItem | null>(null);
  const [sentenceInput, setSentenceInput] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [newWord, setNewWord] = useState("");
  const [newHindi, setNewHindi] = useState("");
  const [newDef, setNewDef] = useState("");

  const loadVocab = useCallback(async () => {
    const data = await apiFetch<VocabItem[]>("/api/vocabulary");
    setItems(data);
    if (!selected && data.length > 0) setSelected(data[0]);
  }, [selected]);

  useEffect(() => {
    loadVocab().catch(() => {});
  }, [loadVocab]);

  const speakWord = async (text: string) => {
    const res = await backendFetch(`${API_BASE}/api/tts/speak`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, speed: 0.95 }),
    });
    const blob = await res.blob();
    new Audio(URL.createObjectURL(blob)).play().catch(() => {});
  };

  const reviewCard = async (quality: number) => {
    if (!selected) return;
    await apiFetch(`/api/vocabulary/${selected.id}/review`, {
      method: "POST",
      body: JSON.stringify({ quality }),
    });
    await loadVocab();
  };

  const submitSentence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !sentenceInput.trim()) return;
    const res = await apiFetch<{ grammar: { corrected: string; has_errors: boolean } }>(
      `/api/vocabulary/${selected.id}/sentence`,
      {
        method: "POST",
        body: JSON.stringify({ sentence: sentenceInput }),
      }
    );
    setFeedback(
      res.grammar.has_errors
        ? `Suggested: "${res.grammar.corrected}"`
        : "Great sentence! Natural and grammatically clean."
    );
    setSentenceInput("");
    await loadVocab();
  };

  const addCustomWord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWord.trim()) return;
    await apiFetch("/api/vocabulary", {
      method: "POST",
      body: JSON.stringify({
        word: newWord,
        hindi_meaning: newHindi || "Custom word",
        english_definition: newDef || "Personal vocabulary item",
        example_sentence: `I am practicing using ${newWord} in my daily standup.`,
      }),
    });
    setNewWord("");
    setNewHindi("");
    setNewDef("");
    await loadVocab();
  };

  const filtered = items.filter((i) => {
    if (filter === "saved") return i.saved;
    if (filter === "learned") return i.status === "learned";
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Vocabulary Builder</h1>
          <p className="text-sm text-muted-foreground">
            Spaced repetition flashcards, Hindi meanings, professional idioms, and sentence practice
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setQuizMode(!quizMode);
              setQuizIdx(0);
              setQuizScore(0);
              setQuizAnswered(null);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
              quizMode ? "bg-emerald-500 text-white border-emerald-500" : "bg-card border-border"
            }`}
          >
            {quizMode ? "Exit Quiz" : "Start Quiz"}
          </button>
          <div className="inline-flex rounded-lg border border-border bg-card p-1 text-xs">
            {(["all", "saved", "learned"] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-3 py-1 rounded-md capitalize ${
                  filter === f ? "bg-indigo-500 text-white" : "text-muted-foreground"
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
      </div>

      {quizMode && items.length >= 2 && (
        <div className="rounded-xl border border-indigo-500/30 bg-card p-6 space-y-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Question {quizIdx + 1} of {Math.min(5, items.length)}</span>
            <span>Score: {quizScore}</span>
          </div>
          <div className="text-lg font-semibold">
            What is the meaning of &ldquo;{items[quizIdx % items.length].word}&rdquo; ({items[quizIdx % items.length].hindi_meaning})?
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {items.slice(0, 4).map((opt) => {
              const correct = opt.id === items[quizIdx % items.length].id;
              return (
                <button
                  key={opt.id}
                  disabled={quizAnswered !== null}
                  onClick={() => {
                    setQuizAnswered(opt.word);
                    if (correct) setQuizScore((s) => s + 1);
                  }}
                  className={`p-3 rounded-lg border text-left text-xs ${
                    quizAnswered === null
                      ? "border-border hover:bg-muted"
                      : correct
                      ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                      : quizAnswered === opt.word
                      ? "border-rose-500 bg-rose-500/15 text-rose-300"
                      : "border-border opacity-50"
                  }`}
                >
                  {opt.english_definition}
                </button>
              );
            })}
          </div>
          {quizAnswered !== null && (
            <button
              onClick={() => {
                if (quizIdx + 1 >= Math.min(5, items.length)) {
                  setQuizMode(false);
                } else {
                  setQuizIdx((i) => i + 1);
                  setQuizAnswered(null);
                }
              }}
              className="px-4 py-2 rounded-lg bg-indigo-500 text-white text-xs font-medium"
            >
              {quizIdx + 1 >= Math.min(5, items.length) ? "Finish Quiz" : "Next Question"}
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
          {filtered.map((item) => (
            <button
              key={item.id}
              onClick={() => {
                setSelected(item);
                setFeedback(null);
              }}
              className={`w-full text-left p-3.5 rounded-xl border transition-colors ${
                selected?.id === item.id
                  ? "border-indigo-500 bg-indigo-500/10"
                  : "border-border bg-card hover:bg-muted/50"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm">{item.word}</span>
                <span className="text-[11px] px-2 py-0.5 rounded bg-muted capitalize">{item.status}</span>
              </div>
              <div className="text-xs text-muted-foreground mt-0.5">{item.hindi_meaning}</div>
            </button>
          ))}
        </div>

        <div className="lg:col-span-2 space-y-6">
          {selected && (
            <div className="rounded-xl border border-border bg-card p-6 space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-xs uppercase tracking-wider text-indigo-400 font-semibold">
                    {selected.category.replace("_", " ")}
                  </span>
                  <h2 className="text-2xl font-bold mt-0.5">{selected.word}</h2>
                  <p className="text-sm text-amber-400 mt-0.5">{selected.hindi_meaning}</p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => speakWord(`${selected.word}. ${selected.example_sentence}`)}
                    className="p-2 rounded-lg border border-border hover:bg-muted"
                    title="Listen"
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                  <button
                    onClick={async () => {
                      await apiFetch(`/api/vocabulary/${selected.id}/toggle-save`, { method: "POST" });
                      await loadVocab();
                    }}
                    className={`p-2 rounded-lg border border-border ${selected.saved ? "text-indigo-400" : ""}`}
                    title="Save word"
                  >
                    <Bookmark className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <p className="text-sm">{selected.english_definition}</p>
              <div className="p-3 rounded-lg bg-muted/50 text-sm italic">
                &ldquo;{selected.example_sentence}&rdquo;
              </div>

              <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                <span>Synonyms: {selected.synonyms.join(", ") || "—"}</span>
                <span>Antonyms: {selected.antonyms.join(", ") || "—"}</span>
              </div>

              <div className="pt-2 border-t border-border">
                <div className="text-xs font-semibold mb-2">Spaced Repetition Review</div>
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => reviewCard(1)} className="px-3 py-1.5 rounded-lg border border-rose-500/30 text-rose-400 text-xs">
                    Hard (1d)
                  </button>
                  <button onClick={() => reviewCard(3)} className="px-3 py-1.5 rounded-lg border border-amber-500/30 text-amber-400 text-xs">
                    Good (3d)
                  </button>
                  <button onClick={() => reviewCard(5)} className="px-3 py-1.5 rounded-lg border border-emerald-500/30 text-emerald-400 text-xs inline-flex items-center gap-1">
                    <Check className="h-3.5 w-3.5" /> Mastered (Easy)
                  </button>
                </div>
              </div>

              <form onSubmit={submitSentence} className="pt-3 border-t border-border space-y-2">
                <label className="text-xs font-semibold">Write your own sentence using &ldquo;{selected.word}&rdquo;</label>
                <div className="flex gap-2">
                  <input
                    value={sentenceInput}
                    onChange={(e) => setSentenceInput(e.target.value)}
                    placeholder={`Example: We should ${selected.word.toLowerCase()}...`}
                    className="flex-1 px-3 py-2 rounded-lg bg-background border border-border text-sm"
                  />
                  <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-500 text-white text-xs font-medium">
                    Check
                  </button>
                </div>
                {feedback && <p className="text-xs text-emerald-400">{feedback}</p>}
              </form>
            </div>
          )}

          <form onSubmit={addCustomWord} className="rounded-xl border border-border bg-card p-5 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-1.5">
              <Plus className="h-4 w-4 text-indigo-400" /> Add Custom Word
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                value={newWord}
                onChange={(e) => setNewWord(e.target.value)}
                placeholder="Word (e.g. Idempotent)"
                className="px-3 py-2 rounded-lg bg-background border border-border text-xs"
              />
              <input
                value={newHindi}
                onChange={(e) => setNewHindi(e.target.value)}
                placeholder="Hindi meaning"
                className="px-3 py-2 rounded-lg bg-background border border-border text-xs"
              />
              <input
                value={newDef}
                onChange={(e) => setNewDef(e.target.value)}
                placeholder="Short definition"
                className="px-3 py-2 rounded-lg bg-background border border-border text-xs"
              />
            </div>
            <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-500 text-white text-xs font-medium">
              Add to Vocabulary
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
