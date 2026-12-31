"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Bookmark,
  BookOpen,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Code2,
  Flame,
  GraduationCap,
  Home,
  Lightbulb,
  Plus,
  Sparkles,
  Star,
  Target,
  Trophy,
  Volume2,
  XCircle,
  Zap,
} from "lucide-react";
import { API_BASE, apiFetch, backendFetch } from "@/lib/api";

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

const CATEGORY_META = [
  { key: "all", label: "All Words", Icon: Zap, tone: "text-amber-300" },
  { key: "saved", label: "Saved Words", Icon: Bookmark, tone: "text-sky-300" },
  { key: "learned", label: "Learned", Icon: CheckCircle2, tone: "text-emerald-300" },
  { key: "business", label: "Business & Professional", Icon: Briefcase, tone: "text-blue-300" },
  { key: "tech", label: "Technology & Dev", Icon: Code2, tone: "text-cyan-300" },
  { key: "daily", label: "Daily Life", Icon: Home, tone: "text-yellow-300" },
  { key: "academic", label: "Advanced / Academic", Icon: GraduationCap, tone: "text-violet-300" },
];

export default function VocabularyPage() {
  const [items, setItems] = useState<VocabItem[]>([]);
  const [filter, setFilter] = useState<string>("all");
  const [selected, setSelected] = useState<VocabItem | null>(null);

  // Quiz state
  const [quizMode, setQuizMode] = useState(false);
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizCorrect, setQuizCorrect] = useState(0);
  const [quizIncorrect, setQuizIncorrect] = useState(0);
  const [quizAnswered, setQuizAnswered] = useState<number | null>(null);

  // Sentence & custom word state
  const [sentenceInput, setSentenceInput] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [newWord, setNewWord] = useState("");
  const [newHindi, setNewHindi] = useState("");
  const [newDef, setNewDef] = useState("");
  const [adding, setAdding] = useState(false);

  const loadVocab = useCallback(async () => {
    try {
      const data = await apiFetch<VocabItem[]>("/api/vocabulary");
      setItems(data || []);
      setSelected((prev) => {
        if (!prev && data?.length) return data[0];
        if (prev) return data.find((d) => d.id === prev.id) || data[0] || null;
        return null;
      });
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadVocab();
  }, [loadVocab]);

  const speakWord = async (text: string) => {
    try {
      const res = await backendFetch(`${API_BASE}/api/tts/speak`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, speed: 0.95 }),
      });
      const blob = await res.blob();
      new Audio(URL.createObjectURL(blob)).play().catch(() => {});
    } catch {
      // ignore
    }
  };

  const reviewCard = async (quality: number) => {
    if (!selected) return;
    await apiFetch(`/api/vocabulary/${selected.id}/review`, {
      method: "POST",
      body: JSON.stringify({ quality }),
    });
    await loadVocab();
  };

  const toggleSave = async () => {
    if (!selected) return;
    await apiFetch(`/api/vocabulary/${selected.id}/toggle-save`, {
      method: "POST",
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
      },
    );
    setFeedback(
      res.grammar.has_errors
        ? `Suggested: "${res.grammar.corrected}"`
        : "Great sentence! Natural and grammatically clean.",
    );
    setSentenceInput("");
    await loadVocab();
  };

  const addCustomWord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWord.trim() || adding) return;
    setAdding(true);
    try {
      await apiFetch("/api/vocabulary", {
        method: "POST",
        body: JSON.stringify({
          word: newWord.trim(),
          hindi_meaning: newHindi.trim() || "Custom word",
          english_definition: newDef.trim() || "Personal vocabulary item",
          example_sentence: `I am practicing using "${newWord.trim()}" in my daily conversations.`,
        }),
      });
      setNewWord("");
      setNewHindi("");
      setNewDef("");
      await loadVocab();
    } finally {
      setAdding(false);
    }
  };

  const filtered = useMemo(() => {
    return items.filter((i) => {
      if (filter === "all") return true;
      if (filter === "saved") return i.saved;
      if (filter === "learned") return i.status === "learned";
      const cat = (i.category || "").toLowerCase();
      if (filter === "business") return cat.includes("bus") || cat.includes("prof") || cat.includes("work");
      if (filter === "tech") return cat.includes("tech") || cat.includes("dev") || cat.includes("eng");
      if (filter === "daily") return cat.includes("daily") || cat.includes("ever");
      if (filter === "academic") return cat.includes("acad") || cat.includes("adv");
      return true;
    });
  }, [items, filter]);

  const learnedCount = items.filter((i) => i.status === "learned").length;
  const progressPct = items.length ? Math.round((learnedCount / items.length) * 100) : 0;

  // Deterministic quiz options for the active word
  const quizTotal = Math.min(5, items.length);
  const quizWord = items.length > 0 ? items[quizIdx % items.length] : null;
  const quizOptions = useMemo(() => {
    if (!quizWord || items.length < 2) return [];
    const others = items.filter((i) => i.id !== quizWord.id).slice(0, 3);
    const list = [quizWord, ...others];
    // Deterministic rotate based on quizIdx so order changes between questions
    const shift = quizIdx % list.length;
    return [...list.slice(shift), ...list.slice(0, shift)];
  }, [quizWord, items, quizIdx]);

  const quizDoneCount = quizCorrect + quizIncorrect;
  const quizPct = quizTotal ? Math.round((quizDoneCount / quizTotal) * 100) : 0;

  const startQuiz = () => {
    setQuizMode(true);
    setQuizIdx(0);
    setQuizCorrect(0);
    setQuizIncorrect(0);
    setQuizAnswered(null);
  };

  return (
    <main className="mx-auto max-w-7xl space-y-5 p-4 md:p-6">
      {/* Hero Banner */}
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

        <div className="relative z-10 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl space-y-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/30 bg-violet-500/15 px-3 py-1 text-xs font-medium text-violet-200">
              {quizMode ? (
                <Target className="h-3.5 w-3.5 text-pink-400" />
              ) : (
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
              )}
              {quizMode ? "Test Your Vocabulary" : "Expand Your Vocabulary"}
            </span>
            <h1 className="text-3xl font-extrabold tracking-tight text-white md:text-[2.5rem] leading-tight">
              Vocabulary{" "}
              <span className="bg-gradient-to-r from-violet-400 via-indigo-400 to-sky-400 bg-clip-text text-transparent">
                Builder
              </span>
            </h1>
            <p className="text-xs text-slate-300 sm:text-sm">
              {quizMode
                ? "Take quizzes, reinforce new words, and track your real mastery score."
                : "Learn new words, understand Hindi meanings, and use them confidently."}
            </p>
          </div>

          <button
            type="button"
            onClick={() => (quizMode ? setQuizMode(false) : startQuiz())}
            disabled={!quizMode && items.length < 2}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-5 py-2.5 text-xs font-semibold text-white shadow-[0_0_22px_rgba(124,58,237,0.45)] hover:brightness-110 disabled:opacity-45"
          >
            <Trophy className="h-4 w-4" />
            {quizMode ? "Back to Builder" : "Start Vocabulary Quiz"}
          </button>
        </div>
      </header>

      {/* QUIZ MODE VIEW (matches mockup 2) */}
      {quizMode && quizWord ? (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          <section className="space-y-6 rounded-2xl border border-violet-500/25 bg-[#10142f]/90 p-6 shadow-xl lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-violet-600 to-indigo-500 text-white">
                  <BookOpen className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white">Vocabulary Quiz</h2>
                  <p className="text-xs text-slate-400">
                    Choose the correct meaning of the word below.
                  </p>
                </div>
              </div>
              <span className="rounded-full border border-violet-400/30 bg-violet-500/15 px-3 py-1 text-xs font-semibold text-violet-200">
                Question {quizIdx + 1} of {quizTotal}
              </span>
            </div>

            <div className="flex items-center gap-3.5">
              <button
                type="button"
                onClick={() => void speakWord(quizWord.word)}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-violet-600/30 text-violet-200 ring-1 ring-violet-400/40 hover:bg-violet-600/50"
              >
                <Volume2 className="h-5 w-5" />
              </button>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-3xl font-extrabold text-white">
                  {quizWord.word}
                </span>
                <span className="rounded-full bg-violet-500/25 px-2.5 py-0.5 text-[11px] font-semibold capitalize text-violet-200">
                  {quizWord.category.replace("_", " ")}
                </span>
              </div>
            </div>

            <div className="space-y-2.5">
              {quizOptions.map((opt, idx) => {
                const letter = String.fromCharCode(65 + idx);
                const isCorrect = opt.id === quizWord.id;
                const isPicked = quizAnswered === opt.id;
                let style =
                  "border-white/10 bg-[#151a3c]/60 text-slate-200 hover:border-violet-400/50 hover:bg-[#191f48]";
                if (quizAnswered != null) {
                  if (isCorrect) {
                    style =
                      "border-sky-400 bg-sky-500/15 text-white shadow-[0_0_20px_rgba(56,189,248,0.2)]";
                  } else if (isPicked) {
                    style = "border-rose-500/60 bg-rose-500/15 text-rose-200";
                  } else {
                    style = "border-white/5 bg-[#0b0f26]/50 text-slate-500";
                  }
                }

                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={quizAnswered != null}
                    onClick={() => {
                      setQuizAnswered(opt.id);
                      if (isCorrect) setQuizCorrect((c) => c + 1);
                      else setQuizIncorrect((c) => c + 1);
                    }}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3.5 text-left text-sm transition ${style}`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-violet-500/20 text-xs font-bold text-violet-200">
                        {letter}
                      </span>
                      <span className="min-w-0 break-words">
                        {opt.english_definition}
                      </span>
                    </div>
                    {quizAnswered != null && isCorrect && (
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
                    )}
                    {quizAnswered != null && isPicked && !isCorrect && (
                      <XCircle className="h-5 w-5 shrink-0 text-rose-400" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Trophy className="h-4 w-4 text-amber-400" />
                Score: {quizCorrect} / {quizTotal}
              </div>
              <button
                type="button"
                disabled={quizAnswered == null}
                onClick={() => {
                  if (quizIdx + 1 >= quizTotal) {
                    setQuizMode(false);
                  } else {
                    setQuizIdx((i) => i + 1);
                    setQuizAnswered(null);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-5 py-2.5 text-xs font-semibold text-white shadow-[0_0_20px_rgba(124,58,237,0.45)] hover:brightness-110 disabled:opacity-40"
              >
                {quizIdx + 1 >= quizTotal ? "Finish Quiz" : "Next Question"}{" "}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </section>

          <aside className="space-y-4 lg:col-span-4">
            <div className="rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-5 shadow-lg space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                  <BarChart3 className="h-4 w-4 text-violet-400" />
                  Your Progress
                </h3>
                <button
                  type="button"
                  onClick={() => setQuizMode(false)}
                  className="text-xs text-violet-300 hover:underline"
                >
                  View All
                </button>
              </div>
              <div className="flex items-center gap-4">
                <div
                  className="grid h-24 w-24 shrink-0 place-items-center rounded-full p-2"
                  style={{
                    background: `conic-gradient(#38bdf8 ${quizPct}%, #8b5cf6 ${quizPct}%, rgba(255,255,255,0.08) 0)`,
                  }}
                >
                  <div className="grid h-full w-full place-items-center rounded-full bg-[#10142f] text-center">
                    <div>
                      <div className="text-lg font-extrabold text-white">{quizPct}%</div>
                      <div className="text-[9px] text-slate-400">Completed</div>
                    </div>
                  </div>
                </div>
                <div className="space-y-1.5 text-xs">
                  <div className="font-bold text-white">
                    {quizDoneCount} / {quizTotal} Questions
                  </div>
                  <div className="flex items-center gap-1.5 text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" /> {quizCorrect} Correct
                  </div>
                  <div className="flex items-center gap-1.5 text-rose-300">
                    <XCircle className="h-3.5 w-3.5" /> {quizIncorrect} Incorrect
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-5 shadow-lg space-y-3">
              <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                <Clock className="h-4 w-4 text-violet-400" /> Recent Words
              </h3>
              <ul className="space-y-2.5 text-xs">
                {items.slice(0, 4).map((w) => (
                  <li key={w.id} className="flex items-center gap-2.5">
                    <span className="grid h-6 w-6 place-items-center rounded-full bg-violet-500/20 text-violet-300">
                      <BookOpen className="h-3.5 w-3.5" />
                    </span>
                    <div>
                      <div className="font-semibold text-white">{w.word}</div>
                      <div className="text-[10px] text-slate-400">{w.hindi_meaning}</div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-violet-400/30 bg-gradient-to-br from-violet-700/35 to-[#10142f] p-4 text-xs space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-amber-300">
                <Lightbulb className="h-4 w-4" /> Learning Tip
              </div>
              <p className="text-slate-300">
                Use new words in your daily AI Voice Coach conversations to remember them permanently!
              </p>
            </div>
          </aside>
        </div>
      ) : (
        /* VOCABULARY BUILDER VIEW (matches mockup 1) */
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          {/* Left: Categories + Word List */}
          <aside className="space-y-4 lg:col-span-4">
            <div className="rounded-2xl border border-violet-500/25 bg-[#10142f]/90 p-4 shadow-lg space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-sm font-bold text-white">
                  Vocabulary Categories
                </h2>
                <span className="text-[11px] font-mono text-violet-300">
                  {items.length} words
                </span>
              </div>

              <div className="space-y-1.5">
                {CATEGORY_META.map(({ key, label, Icon, tone }) => {
                  const active = filter === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setFilter(key)}
                      className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left text-xs transition ${
                        active
                          ? "border-violet-400/70 bg-gradient-to-r from-violet-600/35 to-indigo-600/25 text-white shadow-[0_0_18px_rgba(124,58,237,0.3)]"
                          : "border-white/5 bg-[#151a3c]/60 text-slate-300 hover:border-violet-400/30 hover:text-white"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className={`h-4 w-4 ${tone}`} />
                        <span className="font-semibold">{label}</span>
                      </span>
                      <ChevronRight className="h-3.5 w-3.5 text-slate-500" />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Word List */}
            <div className="max-h-72 space-y-1.5 overflow-y-auto rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-3 shadow-lg">
              {filtered.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelected(item);
                    setFeedback(null);
                  }}
                  className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left text-xs transition ${
                    selected?.id === item.id
                      ? "border-violet-400 bg-violet-600/25 text-white"
                      : "border-white/5 bg-[#151a3c]/50 text-slate-300 hover:bg-white/5"
                  }`}
                >
                  <div>
                    <div className="font-semibold text-white">{item.word}</div>
                    <div className="text-[10px] text-amber-300">{item.hindi_meaning}</div>
                  </div>
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] capitalize text-slate-300">
                    {item.status}
                  </span>
                </button>
              ))}
            </div>
          </aside>

          {/* Right: Active Word Spotlight, Add Custom Word & Progress */}
          <div className="space-y-4 lg:col-span-8">
            {selected && (
              <section className="rounded-2xl border border-violet-500/25 bg-[#10142f]/90 p-6 shadow-xl space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/20 px-3 py-1 text-xs font-semibold text-violet-200">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    Selected Word
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void toggleSave()}
                      className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                        selected.saved
                          ? "border-amber-400/50 bg-amber-500/20 text-amber-200"
                          : "border-white/15 bg-white/5 text-slate-200 hover:bg-white/10"
                      }`}
                    >
                      <Bookmark className="h-3.5 w-3.5" />
                      {selected.saved ? "Saved" : "Save"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void reviewCard(5)}
                      className="inline-flex items-center gap-1 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
                    >
                      <Check className="h-3.5 w-3.5" /> Mark as Learned
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
                  <div className="space-y-2 md:col-span-7">
                    <div className="flex items-center gap-3">
                      <h2 className="text-3xl font-extrabold text-white md:text-4xl">
                        {selected.word}
                      </h2>
                      <button
                        type="button"
                        onClick={() => void speakWord(`${selected.word}. ${selected.example_sentence}`)}
                        title="Listen"
                        className="grid h-10 w-10 place-items-center rounded-full bg-violet-600/30 text-violet-200 ring-1 ring-violet-400/40 hover:bg-violet-600/50"
                      >
                        <Volume2 className="h-5 w-5" />
                      </button>
                    </div>
                    <p className="text-sm font-medium text-amber-300">
                      {selected.hindi_meaning}
                    </p>
                    <span className="inline-block rounded-full bg-violet-500/20 px-2.5 py-0.5 text-[11px] font-semibold capitalize text-violet-200">
                      {selected.category.replace("_", " ")}
                    </span>
                    <p className="pt-1 text-sm text-slate-200 leading-relaxed">
                      {selected.english_definition}
                    </p>
                  </div>

                  <div className="rounded-xl border border-violet-500/20 bg-[#0b0f26]/80 p-4 md:col-span-5 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                      <Lightbulb className="h-3.5 w-3.5" /> Example Sentence
                    </div>
                    <p className="text-xs leading-relaxed text-slate-200">
                      {selected.example_sentence}
                    </p>
                    {selected.user_sentence && (
                      <p className="border-t border-white/10 pt-2 text-[11px] text-emerald-300">
                        Your sentence: &ldquo;{selected.user_sentence}&rdquo;
                      </p>
                    )}
                  </div>
                </div>

                {/* Synonyms / Antonyms / Status / Review */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
                  <div className="rounded-xl border border-white/10 bg-[#151a3c]/60 p-3">
                    <div className="font-bold text-rose-300">Synonyms</div>
                    <div className="mt-1 text-slate-300">
                      {selected.synonyms?.length ? selected.synonyms.join(", ") : "—"}
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#151a3c]/60 p-3">
                    <div className="font-bold text-emerald-300">Antonyms</div>
                    <div className="mt-1 text-slate-300">
                      {selected.antonyms?.length ? selected.antonyms.join(", ") : "—"}
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#151a3c]/60 p-3">
                    <div className="font-bold text-violet-300">Status</div>
                    <div className="mt-1 capitalize text-white">
                      {selected.status}
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#151a3c]/60 p-3">
                    <div className="font-bold text-sky-300">Next Review</div>
                    <div className="mt-1 text-white">
                      {selected.interval_days} day(s)
                    </div>
                  </div>
                </div>

                {/* Practice your own sentence */}
                <form onSubmit={submitSentence} className="flex flex-wrap gap-2">
                  <input
                    value={sentenceInput}
                    onChange={(e) => setSentenceInput(e.target.value)}
                    placeholder={`Write your own sentence using "${selected.word}"...`}
                    className="min-w-[200px] flex-1 rounded-xl border border-white/10 bg-[#0b0f26] px-3.5 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:border-violet-400"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
                  >
                    Check Sentence
                  </button>
                </form>
                {feedback && (
                  <p className="text-xs text-emerald-300">{feedback}</p>
                )}
              </section>
            )}

            {/* Add Custom Word + Your Progress */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
              <form
                onSubmit={addCustomWord}
                className="space-y-3 rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-5 shadow-lg md:col-span-8"
              >
                <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                  <Plus className="h-4 w-4 text-violet-400" />
                  Add Custom Word
                </h3>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <input
                    value={newWord}
                    onChange={(e) => setNewWord(e.target.value)}
                    placeholder="Word (e.g. scalable)"
                    className="rounded-xl border border-white/10 bg-[#0b0f26] px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:border-violet-400"
                  />
                  <input
                    value={newHindi}
                    onChange={(e) => setNewHindi(e.target.value)}
                    placeholder="Hindi meaning (optional)"
                    className="rounded-xl border border-white/10 bg-[#0b0f26] px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:border-violet-400"
                  />
                  <input
                    value={newDef}
                    onChange={(e) => setNewDef(e.target.value)}
                    placeholder="Short definition"
                    className="rounded-xl border border-white/10 bg-[#0b0f26] px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:border-violet-400"
                  />
                </div>
                <button
                  type="submit"
                  disabled={adding || !newWord.trim()}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-4 py-2.5 text-xs font-semibold text-white shadow-[0_0_18px_rgba(124,58,237,0.4)] hover:brightness-110 disabled:opacity-45"
                >
                  <Plus className="h-3.5 w-3.5" /> Add to Vocabulary
                </button>
              </form>

              <div className="flex flex-col justify-between rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-5 shadow-lg md:col-span-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-white">Your Progress</h3>
                  <Link href="/reports" className="text-[11px] text-violet-300 hover:underline">
                    View Details →
                  </Link>
                </div>
                <div className="mt-3 flex items-center gap-3.5">
                  <div
                    className="grid h-20 w-20 shrink-0 place-items-center rounded-full p-1.5"
                    style={{
                      background: `conic-gradient(#38bdf8 ${progressPct}%, #8b5cf6 ${progressPct}%, rgba(255,255,255,0.08) 0)`,
                    }}
                  >
                    <div className="grid h-full w-full place-items-center rounded-full bg-[#10142f] text-sm font-extrabold text-white">
                      {progressPct}%
                    </div>
                  </div>
                  <div className="space-y-1 text-xs">
                    <div className="text-slate-400">Words Learned</div>
                    <div className="text-lg font-extrabold text-white">
                      {learnedCount} / {items.length}
                    </div>
                    <div className="inline-flex items-center gap-1 text-[11px] text-amber-300">
                      <Flame className="h-3.5 w-3.5" /> Keep practicing!
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
