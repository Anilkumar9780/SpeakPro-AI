"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Briefcase,
  Calendar,
  Check,
  CheckCircle2,
  Code2,
  Coffee,
  Lightbulb,
  Loader2,
  Mic,
  Send,
  Sparkles,
  Star,
  Users,
  Volume2,
} from "lucide-react";
import { AccessibleDiff, DiffToken } from "@/components/AccessibleDiff";
import { apiFetch } from "@/lib/api";

interface Scenario {
  id: string;
  title: string;
  prompt: string;
}

interface ChatItem {
  role: "user" | "assistant";
  text: string;
  audio_base64?: string | null;
  grammar?: {
    has_errors: boolean;
    corrected: string;
    professional: string;
    explanation_en: string;
    explanation_hi: string;
    diff_tokens?: DiffToken[];
  } | null;
  fluency?: {
    wpm: number;
    filler_count: number;
    suggestions: string[];
  };
}

const MODE_CARDS = [
  {
    id: "daily",
    label: "Daily English",
    sub: "Talk about everyday topics",
    Icon: Calendar,
    iconColor: "text-sky-300",
  },
  {
    id: "office",
    label: "Office English",
    sub: "Professional workplace chats",
    Icon: Briefcase,
    iconColor: "text-blue-300",
  },
  {
    id: "developer",
    label: "Developer English",
    sub: "Discuss tech & programming",
    Icon: Code2,
    iconColor: "text-indigo-300",
  },
  {
    id: "interview",
    label: "Interview",
    sub: "Ace your interviews",
    Icon: Users,
    iconColor: "text-violet-300",
  },
  {
    id: "confidence",
    label: "Confidence",
    sub: "Build speaking confidence",
    Icon: Star,
    iconColor: "text-amber-300",
  },
  {
    id: "free",
    label: "Free Talk",
    sub: "Talk about anything",
    Icon: Coffee,
    iconColor: "text-pink-300",
  },
];

export default function ConversationPage() {
  const [scenarios, setScenarios] = useState<Record<string, Scenario[]>>({});
  const [mode, setMode] = useState("daily");
  const [selectedTopic, setSelectedTopic] = useState("Daily Routine");
  const [correctionMode, setCorrectionMode] = useState<
    "instant" | "conversation" | "strict"
  >("instant");
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatItem[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [userName, setUserName] = useState("");
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    apiFetch<Record<string, Scenario[]>>("/api/practice/scenarios")
      .then((data) => {
        setScenarios(data);
        const first = data["daily"]?.[0];
        if (first) setSelectedTopic(first.title);
      })
      .catch(() => { });
    apiFetch<{ full_name?: string }>("/api/v1/auth/me")
      .then((u) => {
        if (u?.full_name) setUserName(u.full_name.split(" ")[0]);
      })
      .catch(() => { });
  }, []);

  const playAudio = (b64?: string | null) => {
    if (!b64) return;
    new Audio(`data:audio/wav;base64,${b64}`).play().catch(() => { });
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || loading) return;
    const text = input.trim();
    setInput("");
    setError(null);
    setMessages((prev) => [...prev, { role: "user", text }]);
    setLoading(true);
    try {
      const res = await apiFetch<{
        session_id: number;
        reply: string;
        grammar: ChatItem["grammar"];
        fluency: ChatItem["fluency"];
        audio_base64?: string | null;
      }>("/api/chat/turn", {
        method: "POST",
        body: JSON.stringify({
          session_id: sessionId,
          message: text,
          mode,
          topic: selectedTopic,
          correction_mode: correctionMode,
          duration_seconds: Math.max(2, text.split(" ").length / 2.2),
          include_audio: true,
        }),
      });
      setSessionId(res.session_id);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: res.reply,
          grammar: res.grammar,
          fluency: res.fluency,
          audio_base64: res.audio_base64,
        },
      ]);
      playAudio(res.audio_base64);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to get AI response",
      );
    } finally {
      setLoading(false);
      setTimeout(
        () => chatEndRef.current?.scrollIntoView({ behavior: "smooth" }),
        80,
      );
    }
  };

  const modeScenarios = scenarios[mode] || [];
  const activeScenario = modeScenarios.find((s) => s.title === selectedTopic);
  const userTurns = messages.filter((m) => m.role === "user").length;
  const targetTurns = 8;
  const progressPct = Math.min(100, Math.round((userTurns / targetTurns) * 100));

  return (
    <main className="mx-auto max-w-7xl space-y-3 p-0 md:p-0">
      {/* Top Hero Banner with Integrated 6 Mode Cards */}
      <header className="relative overflow-hidden rounded-3xl border border-violet-500/25 bg-[#0c1029] p-5 md:p-6 shadow-2xl space-y-5">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-20 -left-16 h-64 w-64 rounded-full bg-violet-600/25 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute right-0 top-0 h-full w-1/2 bg-gradient-to-l from-indigo-900/35 to-transparent"
        />
        <div className="pointer-events-none absolute right-0 top-0 hidden h-[68%] w-[44%] lg:block">
          <img
            src="/interview-hero-robot.jpg"
            alt=""
            className="h-full w-full object-cover object-[78%_center] opacity-90"
            style={{
              maskImage:
                "linear-gradient(to left, rgba(0,0,0,1) 46%, rgba(0,0,0,0) 100%)",
              WebkitMaskImage:
                "linear-gradient(to left, rgba(0,0,0,1) 46%, rgba(0,0,0,0) 100%)",
            }}
          />
        </div>

        <div className="relative z-10 max-w-2xl space-y-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/30 bg-violet-500/15 px-3 py-1 text-xs font-medium text-violet-200">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
            AI Conversation Practice
          </span>
          <h1 className="text-3xl font-extrabold tracking-tight text-white md:text-[2.5rem] leading-tight">
            Conversation{" "}
            <span className="bg-gradient-to-r from-violet-400 via-indigo-400 to-sky-400 bg-clip-text text-transparent">
              Practice Modes
            </span>
          </h1>
          <p className="text-xs text-slate-300 sm:text-sm">
            Choose a scenario and have a natural conversation with your AI partner.
          </p>
        </div>

        {/* 6 Visual Mode Selector Cards */}
        <div className="relative z-10 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {MODE_CARDS.map((card) => {
            const active = mode === card.id;
            const Icon = card.Icon;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => {
                  setMode(card.id);
                  setSessionId(null);
                  setMessages([]);
                  const first = scenarios[card.id]?.[0];
                  if (first) setSelectedTopic(first.title);
                }}
                className={`relative flex flex-col items-center justify-between gap-2.5 rounded-2xl border p-3.5 text-center transition ${active
                    ? "border-sky-400/80 bg-gradient-to-b from-violet-600/35 to-indigo-900/50 shadow-[0_0_26px_rgba(56,189,248,0.28)]"
                    : "border-white/10 bg-white/[0.05] hover:border-violet-400/40 hover:bg-white/[0.08]"
                  }`}
              >
                {active && (
                  <span className="absolute right-2 top-2 grid h-5 w-5 place-items-center rounded-full bg-sky-400 text-[#0c1029]">
                    <Check className="h-3 w-3 stroke-[3]" />
                  </span>
                )}
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-white/10">
                  <Icon className={`h-5 w-5 ${card.iconColor}`} />
                </div>
                <div className="space-y-0.5">
                  <div className="text-xs font-bold text-white">
                    {card.label}
                  </div>
                  <div className="text-[10px] leading-snug text-slate-300/80">
                    {card.sub}
                  </div>
                </div>
                <span
                  className={`mt-0.5 inline-flex w-full items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-semibold transition ${active
                      ? "bg-gradient-to-r from-violet-600 to-indigo-500 text-white shadow-[0_0_14px_rgba(124,58,237,0.45)]"
                      : "border border-white/15 bg-white/5 text-slate-200"
                    }`}
                >
                  {active ? (
                    <>
                      Select <Check className="h-3 w-3" />
                    </>
                  ) : (
                    "Select"
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </header>

      {/* Main 2-Column Chat & Right Rail */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* Left: Start Your Conversation Chat Card */}
        <section className="flex min-h-[500px] flex-col overflow-hidden rounded-2xl border border-violet-500/25 bg-[#10142f]/90 shadow-xl lg:col-span-8">
          {/* Chat Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-3.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-violet-600/25 text-violet-300">
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-bold text-white">
                  Start Your Conversation
                </h2>
                <p className="truncate text-[11px] text-slate-400">
                  {selectedTopic}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={correctionMode}
                onChange={(e) =>
                  setCorrectionMode(
                    e.target.value as "instant" | "conversation" | "strict",
                  )
                }
                className="rounded-xl border border-white/10 bg-[#0b0f26] px-3 py-1.5 text-[11px] font-medium text-slate-200 outline-none focus:border-violet-400"
              >
                <option value="instant">Instant Correction</option>
                <option value="conversation">Conversation Mode</option>
                <option value="strict">Strict Teacher</option>
              </select>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-3 py-1 text-[11px] font-semibold text-emerald-300">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                Live
              </span>
            </div>
          </div>

          {/* Scenario Quick Chips */}
          {modeScenarios.length > 0 && (
            <div className="flex flex-wrap gap-1.5 border-b border-white/5 bg-[#0b0f26]/50 px-4 py-2.5">
              {modeScenarios.slice(0, 6).map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => {
                    setSelectedTopic(sc.title);
                    setSessionId(null);
                    setMessages([]);
                  }}
                  className={`rounded-full border px-3 py-1 text-[11px] font-medium transition ${selectedTopic === sc.title
                      ? "border-violet-400 bg-violet-600/30 text-white"
                      : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
                    }`}
                >
                  {sc.title}
                </button>
              ))}
            </div>
          )}

          {/* Chat Thread */}
          <div className="flex-1 space-y-4 overflow-y-auto p-5 max-h-[380px]">
            {/* Initial AI Greeting */}
            <div className="flex items-start gap-3">
              <img
                src="/interview-hero-robot.jpg"
                alt="AI Partner"
                className="h-10 w-10 shrink-0 rounded-full border border-violet-400/40 object-cover object-[76%_center]"
              />
              <div className="max-w-[82%] space-y-1.5 rounded-2xl rounded-tl-sm border border-violet-500/25 bg-[#151a3c] px-4 py-3 text-sm text-slate-100">
                <p>
                  Hello{userName ? ` ${userName}` : ""}!{" "}
                  {activeScenario?.prompt ||
                    "How's your day going? What's something interesting you worked on recently?"}
                </p>
              </div>
            </div>

            {messages.map((m, idx) => (
              <div key={idx} className="space-y-2">
                {m.role === "user" ? (
                  <div className="flex items-end justify-end gap-2.5">
                    <div className="max-w-[80%] rounded-2xl rounded-tr-sm bg-gradient-to-r from-violet-600 to-indigo-500 px-4 py-2.5 text-sm text-white shadow-[0_8px_20px_rgba(124,58,237,0.3)]">
                      {m.text}
                    </div>
                    <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-violet-500/25 text-xs font-bold text-violet-200 ring-1 ring-violet-400/30">
                      {(userName || "U")[0].toUpperCase()}
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-3">
                    <img
                      src="/interview-hero-robot.jpg"
                      alt="AI Partner"
                      className="h-10 w-10 shrink-0 rounded-full border border-violet-400/40 object-cover object-[76%_center]"
                    />
                    <div className="max-w-[82%] space-y-2">
                      <div className="rounded-2xl rounded-tl-sm border border-violet-500/25 bg-[#151a3c] px-4 py-3 text-sm text-slate-100">
                        <p>{m.text}</p>
                        {m.audio_base64 && (
                          <button
                            type="button"
                            onClick={() => playAudio(m.audio_base64)}
                            className="mt-2 inline-flex items-center gap-1 rounded-full bg-violet-500/20 px-2.5 py-0.5 text-[11px] font-medium text-violet-200 hover:bg-violet-500/30"
                          >
                            <Volume2 className="h-3 w-3" /> Replay audio
                          </button>
                        )}
                      </div>

                      {m.grammar && m.grammar.has_errors && (
                        <div className="space-y-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs">
                          <div className="flex items-center gap-1 font-semibold text-amber-300">
                            <Sparkles className="h-3.5 w-3.5" /> Grammar &amp; Professional Upgrade
                          </div>
                          {m.grammar.diff_tokens && (
                            <AccessibleDiff tokens={m.grammar.diff_tokens} />
                          )}
                          <p className="text-violet-200">
                            <span className="font-semibold">Professional:</span>{" "}
                            {m.grammar.professional}
                          </p>
                          {m.grammar.explanation_hi && (
                            <p className="text-slate-300">
                              {m.grammar.explanation_hi}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))}

            {loading && (
              <div className="flex items-center gap-2 text-xs text-violet-300">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Coach is responding...
              </div>
            )}
            {error && <p className="text-xs text-rose-400">{error}</p>}
            <div ref={chatEndRef} />
          </div>

          {/* Input Bar */}
          <form
            onSubmit={sendMessage}
            className="flex items-center gap-2.5 border-t border-white/10 bg-[#0b0f26]/90 p-3.5"
          >
            <Link
              href="/voice"
              title="Switch to live Voice Call"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-violet-600 to-indigo-500 text-white shadow-[0_0_18px_rgba(124,58,237,0.45)] transition hover:brightness-110"
            >
              <Mic className="h-4 w-4" />
            </Link>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type or speak your response..."
              className="flex-1 rounded-xl border border-white/10 bg-[#121738] px-4 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none focus:border-violet-400"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-5 py-2.5 text-xs font-semibold text-white shadow-[0_0_18px_rgba(124,58,237,0.45)] transition hover:brightness-110 disabled:opacity-45"
            >
              <Send className="h-3.5 w-3.5" /> Send
            </button>
          </form>
        </section>

        {/* Right Rail: Conversation Tips + Your Progress */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="space-y-4 rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-5 shadow-lg">
            <h3 className="flex items-center gap-2 text-sm font-bold text-white">
              <Lightbulb className="h-4 w-4 text-amber-400" />
              Conversation Tips
            </h3>
            <ul className="space-y-3 text-xs text-slate-200">
              {[
                "Speak naturally and confidently",
                "Use complete sentences",
                "Try to share your opinions",
                "Ask follow-up questions",
                "Learn from AI feedback",
              ].map((tip) => (
                <li key={tip} className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-violet-400" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-4 rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-5 shadow-lg">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                <BarChart3 className="h-4 w-4 text-sky-400" />
                Your Progress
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
                  background: `conic-gradient(#8b5cf6 ${progressPct}%, #38bdf8 ${progressPct}%, rgba(255,255,255,0.08) 0)`,
                }}
              >
                <div className="grid h-full w-full place-items-center rounded-full bg-[#10142f]">
                  <span className="text-xl font-extrabold text-white">
                    {progressPct}%
                  </span>
                </div>
              </div>
              <div className="space-y-1">
                <div className="text-xs text-slate-400">
                  Session Turns Completed
                </div>
                <div className="text-2xl font-extrabold text-white">
                  {userTurns} / {targetTurns}
                </div>
                <p className="text-[11px] text-slate-400">
                  {userTurns >= targetTurns
                    ? "Great conversation session!"
                    : "Keep going to hit today's goal."}
                </p>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
