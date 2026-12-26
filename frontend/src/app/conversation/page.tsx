"use client";

import React, { useEffect, useState } from "react";
import { MessageSquare, Send, Sparkles, Volume2 } from "lucide-react";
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

export default function ConversationPage() {
  const [scenarios, setScenarios] = useState<Record<string, Scenario[]>>({});
  const [mode, setMode] = useState("developer");
  const [selectedTopic, setSelectedTopic] = useState("Code Review Discussion");
  const [correctionMode, setCorrectionMode] = useState<"instant" | "conversation" | "strict">("instant");
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatItem[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<Record<string, Scenario[]>>("/api/practice/scenarios")
      .then((data) => setScenarios(data))
      .catch(() => {});
  }, []);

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
        { role: "assistant", text: res.reply, grammar: res.grammar, fluency: res.fluency },
      ]);
      if (res.audio_base64) {
        new Audio(`data:audio/wav;base64,${res.audio_base64}`).play().catch(() => {});
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to get AI response");
    } finally {
      setLoading(false);
    }
  };

  const modeTabs = [
    { id: "daily", label: "Daily English" },
    { id: "office", label: "Office English" },
    { id: "developer", label: "Developer English" },
    { id: "interview", label: "Interview" },
    { id: "confidence", label: "Confidence" },
    { id: "free", label: "Free Talk" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Conversation Practice Modes</h1>
          <p className="text-sm text-muted-foreground">
            Choose a real-world scenario and practice with your personal AI English teacher
          </p>
        </div>

        <select
          value={correctionMode}
          onChange={(e) => setCorrectionMode(e.target.value as "instant" | "conversation" | "strict")}
          className="px-3 py-2 rounded-lg bg-card border border-border text-xs font-medium"
        >
          <option value="instant">Instant Correction</option>
          <option value="conversation">Conversation Mode (No Interruptions)</option>
          <option value="strict">Strict Teacher Mode</option>
        </select>
      </div>

      <div className="flex flex-wrap gap-2">
        {modeTabs.map((t) => (
          <button
            key={t.id}
            onClick={() => {
              setMode(t.id);
              setSessionId(null);
              const first = scenarios[t.id]?.[0];
              if (first) setSelectedTopic(first.title);
            }}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors ${
              mode === t.id
                ? "bg-indigo-500 text-white border-indigo-500"
                : "bg-card border-border text-muted-foreground hover:text-foreground"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Scenarios */}
        <div className="space-y-2.5">
          <h2 className="text-sm font-semibold">Scenarios</h2>
          {(scenarios[mode] || []).map((sc) => (
            <button
              key={sc.id}
              onClick={() => {
                setSelectedTopic(sc.title);
                setSessionId(null);
                setMessages([]);
              }}
              className={`w-full text-left p-3.5 rounded-xl border transition-colors ${
                selectedTopic === sc.title
                  ? "border-indigo-500 bg-indigo-500/10"
                  : "border-border bg-card hover:bg-muted/50"
              }`}
            >
              <div className="text-sm font-medium">{sc.title}</div>
              <p className="text-xs text-muted-foreground mt-1">{sc.prompt}</p>
            </button>
          ))}
        </div>

        {/* Chat Area */}
        <div className="lg:col-span-2 rounded-xl border border-border bg-card flex flex-col min-h-[460px]">
          <div className="px-4 py-3 border-b border-border flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <MessageSquare className="h-4 w-4 text-indigo-400" />
              <span>{selectedTopic}</span>
            </div>
            <span className="text-xs text-muted-foreground capitalize">{mode}</span>
          </div>

          <div className="flex-1 p-4 space-y-4 overflow-y-auto max-h-[420px]">
            {messages.length === 0 && (
              <div className="text-center py-12 text-xs text-muted-foreground">
                Start the conversation below! Try answering the scenario prompt in 2–4 sentences.
              </div>
            )}
            {messages.map((m, idx) => (
              <div key={idx} className="space-y-2">
                <div className={m.role === "user" ? "text-right" : "text-left"}>
                  <div
                    className={`inline-block px-4 py-2.5 rounded-2xl text-sm max-w-[85%] ${
                      m.role === "user"
                        ? "bg-indigo-500 text-white"
                        : "bg-muted text-foreground"
                    }`}
                  >
                    {m.text}
                  </div>
                </div>
                {m.grammar && m.grammar.has_errors && (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs space-y-1.5">
                    <div className="font-semibold text-amber-400 flex items-center gap-1">
                      <Sparkles className="h-3.5 w-3.5" /> Grammar & Professional Upgrade
                    </div>
                    {m.grammar.diff_tokens && <AccessibleDiff tokens={m.grammar.diff_tokens} />}
                    <p className="text-indigo-400">
                      <span className="font-medium">Professional:</span> {m.grammar.professional}
                    </p>
                    {m.grammar.explanation_hi && (
                      <p className="text-muted-foreground">{m.grammar.explanation_hi}</p>
                    )}
                  </div>
                )}
              </div>
            ))}
            {loading && <p className="text-xs text-muted-foreground animate-pulse">Coach is thinking...</p>}
            {error && <p className="text-xs text-rose-400">{error}</p>}
          </div>

          <form onSubmit={sendMessage} className="p-3 border-t border-border flex gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Write your response in English..."
              className="flex-1 px-3.5 py-2 rounded-lg bg-background border border-border text-sm"
            />
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 rounded-lg bg-indigo-500 hover:bg-indigo-600 disabled:opacity-50 text-white text-sm font-medium inline-flex items-center gap-1.5"
            >
              <Send className="h-4 w-4" /> Send
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
