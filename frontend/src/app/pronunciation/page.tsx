"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Clock,
  Lightbulb,
  Loader2,
  Mic,
  Square,
  Star,
  Target,
  Trophy,
  Volume2,
} from "lucide-react";
import { API_BASE, apiFetch, backendFetch } from "@/lib/api";

interface Drill {
  id: string;
  focus_area: string;
  title: string;
  tip: string;
  hindi_tip: string;
  words: Array<{ word: string; syllables: string; stress: string }>;
  sentence: string;
}

interface EvalResult {
  target_text: string;
  transcript: string;
  duration_sec: number;
  speech_rate_wpm: number;
  avg_recognition_confidence: number | null;
  mismatched_words: string[];
  uncertain_words: string[];
  feedback: string;
  disclaimer: string;
}

interface LocalHistoryItem {
  id: string;
  topic: string;
  score: number;
  time: string;
  status: string;
}

function encodeWav(samples: Float32Array, sampleRate: number): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, samples.length * 2, true);
  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }
  return new Blob([buffer], { type: "audio/wav" });
}

export default function PronunciationPage() {
  const [drills, setDrills] = useState<Drill[]>([]);
  const [selected, setSelected] = useState<Drill | null>(null);
  const [activeWordIdx, setActiveWordIdx] = useState<number | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [evaluating, setEvaluating] = useState(false);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [result, setResult] = useState<EvalResult | null>(null);
  const [history, setHistory] = useState<LocalHistoryItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const chunksRef = useRef<Float32Array[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const procRef = useRef<ScriptProcessorNode | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    apiFetch<Drill[]>("/api/pronunciation/drills")
      .then((data) => {
        setDrills(data || []);
        if (data?.length > 0) setSelected(data[0]);
      })
      .catch(() => { });
  }, []);

  useEffect(() => {
    if (recording) {
      setRecordSeconds(0);
      timerRef.current = setInterval(() => setRecordSeconds((s) => s + 1), 1000);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [recording]);

  const playReference = async (text: string) => {
    try {
      const res = await backendFetch(`${API_BASE}/api/pronunciation/reference-audio`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, speed: 0.9 }),
      });
      const blob = await res.blob();
      new Audio(URL.createObjectURL(blob)).play().catch(() => { });
    } catch {
      // ignore
    }
  };

  const targetText =
    activeWordIdx != null && selected?.words[activeWordIdx]
      ? selected.words[activeWordIdx].word.replace("/", " ")
      : selected?.sentence || "";

  const startRecording = async () => {
    setError(null);
    setResult(null);
    chunksRef.current = [];
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const ctx = new AudioContext({ sampleRate: 16000 });
      audioCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const proc = ctx.createScriptProcessor(4096, 1, 1);
      procRef.current = proc;
      proc.onaudioprocess = (e) => {
        chunksRef.current.push(new Float32Array(e.inputBuffer.getChannelData(0)));
      };
      src.connect(proc);
      proc.connect(ctx.destination);
      setRecording(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Microphone access failed");
    }
  };

  const stopAndEvaluate = async () => {
    setRecording(false);
    procRef.current?.disconnect();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    const sr = audioCtxRef.current?.sampleRate || 16000;
    audioCtxRef.current?.close().catch(() => { });

    const totalLen = chunksRef.current.reduce((acc, c) => acc + c.length, 0);
    const merged = new Float32Array(totalLen);
    let pos = 0;
    for (const c of chunksRef.current) {
      merged.set(c, pos);
      pos += c.length;
    }

    const wavBlob = encodeWav(merged, sr);
    setRecordedUrl(URL.createObjectURL(wavBlob));
    if (!selected || !targetText) return;

    setEvaluating(true);
    try {
      const form = new FormData();
      form.append("target_text", targetText);
      form.append("focus_area", selected.focus_area);
      form.append("audio", wavBlob, "attempt.wav");
      const res = await apiFetch<EvalResult>("/api/pronunciation/evaluate", {
        method: "POST",
        body: form,
      });
      setResult(res);
      const score =
        res.avg_recognition_confidence != null
          ? Math.round(res.avg_recognition_confidence * 100)
          : res.mismatched_words.length === 0
            ? 90
            : Math.max(40, 85 - res.mismatched_words.length * 15);
      setHistory((prev) => [
        {
          id: `${Date.now()}`,
          topic: selected.focus_area,
          score,
          time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          status: score >= 85 ? "Excellent" : score >= 65 ? "Good" : "Keep Practicing",
        },
        ...prev.slice(0, 5),
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Evaluation failed");
    } finally {
      setEvaluating(false);
    }
  };

  const accuracyPct =
    result?.avg_recognition_confidence != null
      ? Math.round(result.avg_recognition_confidence * 100)
      : result
        ? result.mismatched_words.length === 0
          ? 90
          : Math.max(40, 85 - result.mismatched_words.length * 15)
        : null;

  const fmtTimer = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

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
            Improve Your Pronunciation
          </span>
          <h1 className="text-3xl font-extrabold tracking-tight text-white md:text-[2.5rem] leading-tight">
            Pronunciation{" "}
            <span className="bg-gradient-to-r from-violet-400 via-indigo-400 to-sky-400 bg-clip-text text-transparent">
              Trainer
            </span>
          </h1>
          <p className="text-xs text-slate-300 sm:text-sm">
            Master clear English pronunciation with local Whisper AI feedback and real-time drills tailored for Hindi speakers.
          </p>
        </div>
      </header>

      {/* Practice Topic Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 mr-1">
          <Target className="h-4 w-4 text-pink-400" /> Practice Topics:
        </span>
        {drills.map((d) => {
          const active = selected?.id === d.id;
          return (
            <button
              key={d.id}
              type="button"
              onClick={() => {
                setSelected(d);
                setActiveWordIdx(null);
                setResult(null);
              }}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${active
                  ? "border-violet-400 bg-gradient-to-r from-violet-600 to-indigo-500 text-white shadow-[0_0_18px_rgba(124,58,237,0.5)]"
                  : "border-white/10 bg-[#10142f]/80 text-slate-300 hover:border-violet-400/40 hover:text-white"
                }`}
            >
              {d.focus_area}
            </button>
          );
        })}
      </div>

      {/* Main 2-Column Practice Area & Analysis Sidebar */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* Left: Start Pronunciation Practice */}
        <div className="space-y-4 lg:col-span-8">
          <section className="relative overflow-hidden rounded-2xl border border-violet-500/25 bg-[#10142f]/90 p-6 shadow-xl space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="grid h-8 w-8 place-items-center rounded-lg bg-violet-600/25 text-violet-300">
                  <Mic className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-white md:text-base">
                    Start Pronunciation Practice
                  </h2>
                  {selected && (
                    <p className="text-[11px] text-slate-400">{selected.title}</p>
                  )}
                </div>
              </div>
              {selected && (
                <span className="rounded-xl border border-white/10 bg-[#0b0f26] px-3 py-1.5 text-xs font-semibold text-violet-200">
                  {selected.focus_area}
                </span>
              )}
            </div>

            {/* Target Prompt Display */}
            <div className="flex flex-col items-center gap-4 text-center">
              <p className="text-xs font-medium text-slate-400">
                {activeWordIdx != null ? "Say the following word:" : "Say the following sentence:"}
              </p>

              <div className="flex w-full max-w-xl items-center gap-3 rounded-2xl border border-sky-400/40 bg-gradient-to-r from-violet-900/50 via-[#141a42] to-sky-900/40 p-3 shadow-[0_0_28px_rgba(56,189,248,0.18)]">
                <button
                  type="button"
                  onClick={() => targetText && void playReference(targetText)}
                  title="Listen to reference pronunciation"
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-violet-600 text-white shadow-[0_0_16px_rgba(124,58,237,0.45)] transition hover:brightness-110"
                >
                  <Volume2 className="h-5 w-5" />
                </button>
                <div className="flex-1 px-2 text-lg font-extrabold text-white sm:text-xl leading-snug">
                  {targetText || "Select a drill topic above"}
                </div>
              </div>

              {/* Word Drill Chips */}
              {selected && (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveWordIdx(null);
                      setResult(null);
                    }}
                    className={`rounded-full border px-3 py-1 text-[11px] font-medium transition ${activeWordIdx == null
                        ? "border-sky-400 bg-sky-500/20 text-sky-200"
                        : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
                      }`}
                  >
                    Full Sentence
                  </button>
                  {selected.words.map((w, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setActiveWordIdx(idx);
                        setResult(null);
                      }}
                      className={`rounded-full border px-3 py-1 text-[11px] font-medium transition ${activeWordIdx === idx
                          ? "border-sky-400 bg-sky-500/20 text-sky-200"
                          : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
                        }`}
                    >
                      {w.word}
                    </button>
                  ))}
                </div>
              )}

              {/* Animated Waveform Bars */}
              <div className="flex h-10 items-center gap-1" aria-hidden>
                {Array.from({ length: 28 }, (_, i) => {
                  const h = 10 + Math.round(Math.abs(Math.sin(i * 0.55)) * 26);
                  return (
                    <span
                      key={i}
                      className={`w-1 rounded-full bg-gradient-to-t from-violet-500 to-sky-400 transition-all ${recording ? "animate-pulse opacity-100" : "opacity-45"
                        }`}
                      style={{ height: `${recording ? Math.max(8, h) : Math.max(6, Math.round(h * 0.55))}px` }}
                    />
                  );
                })}
              </div>

              {/* Record Button & Timer */}
              <div className="flex items-center justify-center gap-6">
                {!recording ? (
                  <button
                    type="button"
                    disabled={evaluating || !selected}
                    onClick={() => void startRecording()}
                    className="group flex flex-col items-center gap-2 disabled:opacity-50"
                  >
                    <span className="grid h-20 w-20 place-items-center rounded-full bg-gradient-to-br from-violet-600 to-indigo-500 text-white shadow-[0_0_36px_rgba(124,58,237,0.6)] ring-4 ring-violet-500/25 transition group-hover:scale-105">
                      <Mic className="h-8 w-8" />
                    </span>
                    <span className="text-xs font-semibold text-slate-300">
                      Click to Record
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void stopAndEvaluate()}
                    className="flex flex-col items-center gap-2"
                  >
                    <span className="grid h-20 w-20 animate-pulse place-items-center rounded-full bg-gradient-to-br from-rose-600 to-pink-500 text-white shadow-[0_0_36px_rgba(244,63,94,0.6)] ring-4 ring-rose-500/30">
                      <Square className="h-7 w-7 fill-white" />
                    </span>
                    <span className="text-xs font-semibold text-rose-300">
                      Stop &amp; Analyze
                    </span>
                  </button>
                )}

                <div className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#0b0f26] px-3 py-1.5 font-mono text-xs text-slate-200">
                  <Clock className="h-3.5 w-3.5 text-violet-400" />
                  {fmtTimer(recordSeconds)}
                </div>
              </div>

              {recordedUrl && (
                <audio controls src={recordedUrl} className="h-8 max-w-full" />
              )}

              {evaluating && (
                <div className="inline-flex items-center gap-2 text-xs text-violet-300">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Analyzing with local Whisper...
                </div>
              )}

              {error && (
                <p className="text-xs text-rose-400">{error}</p>
              )}

              {result && (
                <div className="w-full rounded-xl border border-white/10 bg-[#0b0f26]/80 p-4 text-left text-xs space-y-1.5">
                  <div>
                    <span className="text-slate-400">Heard: </span>
                    <span className="font-semibold text-white">
                      {result.transcript || "(No clear speech detected)"}
                    </span>
                  </div>
                  <p className="text-slate-300">{result.feedback}</p>
                  {result.mismatched_words.length > 0 && (
                    <p className="text-amber-300">
                      Review words: {result.mismatched_words.join(", ")}
                    </p>
                  )}
                  <p className="text-[11px] text-slate-500">{result.disclaimer}</p>
                </div>
              )}
            </div>
          </section>

          {/* Practice History */}
          <section className="rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-5 shadow-lg space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-bold text-white">
              <Clock className="h-4 w-4 text-violet-400" />
              Practice History
            </h2>
            {history.length === 0 ? (
              <p className="text-xs text-slate-400">
                Record your first attempt above to track accuracy here.
              </p>
            ) : (
              <div className="overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 text-slate-400">
                    <tr>
                      <th className="py-2 pr-4">Time</th>
                      <th className="py-2 pr-4">Topic</th>
                      <th className="py-2 pr-4">Score</th>
                      <th className="py-2 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-slate-200">
                    {history.map((h) => (
                      <tr key={h.id}>
                        <td className="py-2.5 pr-4 text-slate-400">{h.time}</td>
                        <td className="py-2.5 pr-4 font-semibold text-white">{h.topic}</td>
                        <td className="py-2.5 pr-4">
                          <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono font-bold text-emerald-300">
                            {h.score}%
                          </span>
                        </td>
                        <td className="py-2.5 text-right text-sky-300 font-semibold">
                          {h.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        {/* Right Rail: Pronunciation Analysis, AI Tips, Goal */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-5 shadow-lg space-y-4">
            <h3 className="flex items-center gap-2 text-sm font-bold text-white">
              <BarChart3 className="h-4 w-4 text-violet-400" />
              Your Pronunciation Analysis
            </h3>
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
                    <div className="text-[9px] text-slate-400">Accuracy</div>
                  </div>
                </div>
              </div>
              <ul className="space-y-2 text-xs text-slate-200">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  <span>{result ? "Speech Captured" : "Ready to record"}</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  <span>
                    {result?.speech_rate_wpm
                      ? `${Math.round(result.speech_rate_wpm)} WPM`
                      : "Natural Flow"}
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  {result && result.mismatched_words.length > 0 ? (
                    <AlertCircle className="h-3.5 w-3.5 text-amber-400" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  )}
                  <span>
                    {result && result.mismatched_words.length > 0
                      ? `${result.mismatched_words.length} word(s) to review`
                      : "Clear Articulation"}
                  </span>
                </li>
              </ul>
            </div>
          </div>

          <div className="rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-5 shadow-lg space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-bold text-white">
              <Lightbulb className="h-4 w-4 text-amber-400" />
              AI Tips
            </h3>
            <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-[#0b0f26]/75 p-3.5 text-xs">
              <img
                src="/interview-hero-robot.jpg"
                alt="AI Coach"
                className="h-10 w-10 shrink-0 rounded-xl border border-violet-400/30 object-cover object-[76%_center]"
              />
              <div className="space-y-1.5 text-slate-300 leading-relaxed">
                <p>
                  {result?.feedback ||
                    selected?.tip ||
                    "Select a sound drill and record yourself to get specific feedback."}
                </p>
                {selected?.hindi_tip && (
                  <p className="rounded-lg bg-violet-500/10 p-2 text-[11px] text-violet-200">
                    {selected.hindi_tip}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-violet-400/30 bg-gradient-to-br from-violet-700/35 via-indigo-700/25 to-[#10142f] p-5 shadow-lg">
            <div className="flex items-center gap-3.5">
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-amber-500/20 text-amber-300">
                <Trophy className="h-6 w-6" />
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <div>
                  <div className="text-sm font-bold text-white">
                    Your Pronunciation Goal
                  </div>
                  <p className="text-[11px] text-slate-300">
                    Reach 90%+ accuracy across all topics!
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-violet-500 to-sky-400"
                      style={{ width: `${accuracyPct ?? 0}%` }}
                    />
                  </div>
                  <span className="font-mono text-[11px] font-bold text-white">
                    {accuracyPct ?? 0}%
                  </span>
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
