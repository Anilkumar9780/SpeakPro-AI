"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, CheckCircle2, Mic, MicOff, Sparkles, Square, Volume2 } from "lucide-react";
import { API_BASE, WS_BASE } from "@/lib/api";

const PREVIEW_TURNS = [
  { role: "Alex", text: "Tell me about a project you're proud of." },
  { role: "You", text: "I developed a platform using React and Node.js." },
  { role: "Alex", text: "What was the most challenging part of building it?" },
];

const DEMO_MODES = [
  { id: "friendly", label: "Everyday English" },
  { id: "interview", label: "Job Interview" },
  { id: "professional", label: "Office Communication" },
  { id: "free", label: "Free Conversation" },
];

export function HeroAndDemoSection() {
  const [visibleTurn, setVisibleTurn] = useState(1);
  const [demoMode, setDemoMode] = useState("friendly");
  const [demoRunning, setDemoRunning] = useState(false);
  const [demoStatus, setDemoStatus] = useState<string | null>(null);
  const [demoTranscript, setDemoTranscript] = useState<Array<{ role: string; text: string }>>([]);
  const [backendAvailable, setBackendAvailable] = useState<boolean | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setVisibleTurn((t) => (t >= PREVIEW_TURNS.length ? 1 : t + 1));
    }, 2600);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    fetch(`${API_BASE}/api/v1/health`)
      .then((r) => setBackendAvailable(r.ok))
      .catch(() => setBackendAvailable(false));
    return () => {
      wsRef.current?.close();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const stopDemo = () => {
    setDemoRunning(false);
    setDemoStatus("Conversation stopped.");
    wsRef.current?.close();
    wsRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  const startDemo = async () => {
    setDemoStatus("Checking local AI backend & requesting microphone...");
    setDemoTranscript([]);
    try {
      const healthRes = await fetch(`${API_BASE}/api/v1/health`);
      if (!healthRes.ok) throw new Error("Local backend offline");
      setBackendAvailable(true);

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      streamRef.current = stream;

      const ws = new WebSocket(`${WS_BASE}/ws/voice`);
      wsRef.current = ws;
      setDemoRunning(true);
      setDemoStatus("Connected to Alex. Listening...");

      ws.onopen = () => {
        ws.send(JSON.stringify({ type: "config", mode: demoMode, auto_greet: true }));
      };
      ws.onmessage = (ev) => {
        const msg = JSON.parse(ev.data);
        if (msg.type === "user_transcript") {
          setDemoTranscript((p) => [...p, { role: "You", text: msg.text }]);
        } else if (msg.type === "ai_complete") {
          setDemoTranscript((p) => [...p, { role: "Alex", text: msg.text }]);
        }
      };
      ws.onerror = () => {
        setDemoStatus("Could not connect to local voice engine. Open AI Voice Coach for full call.");
        stopDemo();
      };
    } catch {
      setBackendAvailable(false);
      setDemoRunning(false);
      setDemoStatus(
        "Local AI backend is currently unavailable or microphone permission was denied. Showing product preview below."
      );
    }
  };

  return (
    <>
      {/* SECTION 4: HERO */}
      <section id="home" className="relative pt-12 pb-16 md:pt-16 md:pb-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Column */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-6 space-y-6"
          >
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#6C3BFF]/10 border border-[#6C3BFF]/20 text-[#6C3BFF] text-xs font-semibold">
              <Sparkles className="h-3.5 w-3.5" /> Your Personal AI Communication Coach
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-extrabold tracking-tight text-[#0B1026] leading-[1.1]">
              Speak <span className="text-[#6C3BFF]">confidently.</span>
              <br />
              Interview <span className="text-[#6C3BFF]">better.</span>
              <br />
              Grow faster.
            </h1>

            <p className="text-base sm:text-lg text-slate-600 max-w-xl leading-relaxed">
              Practice real conversations, improve your English and prepare for job interviews with an AI coach
              that understands your goals.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <Link
                href="/voice"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#6C3BFF] hover:bg-[#5B2EE8] text-white text-sm font-semibold shadow-lg shadow-[#6C3BFF]/25 transition-all"
              >
                Start Speaking for Free <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/ai-interview"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-white hover:bg-slate-50 text-[#0B1026] border border-slate-200 text-sm font-semibold shadow-sm transition-all"
              >
                Try AI Interview
              </Link>
            </div>

            <p className="text-xs font-medium text-slate-500">
              Practice anytime. Learn at your own pace. Runs 100% locally on your computer.
            </p>
          </motion.div>

          {/* Right Column: Interactive Product Preview */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.08 }}
            className="lg:col-span-6 relative"
          >
            <div className="rounded-3xl bg-white border border-slate-200/90 shadow-xl shadow-slate-200/60 p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-gradient-to-br from-[#6C3BFF] to-[#8B5CF6] flex items-center justify-center text-white shadow-md">
                    <Volume2 className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-[#0B1026]">Alex • AI Coach</div>
                    <div className="text-[11px] text-emerald-600 font-medium flex items-center gap-1">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#29E6B2]" /> Interactive Product Preview
                    </div>
                  </div>
                </div>
                <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-[#F8F9FF] border border-slate-200 text-slate-600">
                  Section 2 of 6 • Projects
                </span>
              </div>

              {/* Animated Orb + Waveform */}
              <div className="flex items-center justify-between gap-4 px-4 py-3 rounded-2xl bg-[#F8F9FF] border border-slate-100">
                <motion.div
                  animate={{ scale: [1, 1.08, 1] }}
                  transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
                  className="h-14 w-14 rounded-full bg-gradient-to-br from-[#6C3BFF] to-[#8B5CF6] flex items-center justify-center text-white shadow-lg shadow-[#6C3BFF]/30 shrink-0"
                >
                  <Mic className="h-6 w-6" />
                </motion.div>

                <div className="flex-1 flex items-center justify-center gap-1 h-10" aria-hidden="true">
                  {[18, 30, 22, 36, 26, 40, 24, 34, 20, 32, 25, 16].map((h, i) => (
                    <motion.span
                      key={i}
                      animate={{ height: [h * 0.45, h, h * 0.5] }}
                      transition={{ duration: 1.1, repeat: Infinity, delay: i * 0.08 }}
                      className="w-1.5 rounded-full bg-[#6C3BFF]/80"
                    />
                  ))}
                </div>

                <div className="h-10 w-10 rounded-full bg-[#29E6B2]/20 text-[#0B1026] flex items-center justify-center shrink-0">
                  <Mic className="h-4 w-4 text-[#0B1026]" />
                </div>
              </div>

              {/* Live Transcript Preview */}
              <div className="space-y-2.5 min-h-[136px]">
                {PREVIEW_TURNS.slice(0, visibleTurn).map((turn, idx) => (
                  <div
                    key={idx}
                    className={`p-3 rounded-2xl text-xs leading-relaxed ${
                      turn.role === "Alex"
                        ? "bg-[#F8F9FF] border border-slate-100 text-[#0B1026]"
                        : "bg-[#6C3BFF]/10 border border-[#6C3BFF]/15 text-[#0B1026] ml-6"
                    }`}
                  >
                    <span className="font-bold mr-1.5 text-[#6C3BFF]">{turn.role}:</span>
                    {turn.text}
                  </div>
                ))}
              </div>

              {/* Floating Grammar & Speaking Feedback Preview */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs space-y-1">
                  <div className="font-semibold text-emerald-800 flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Grammar Polish
                  </div>
                  <div className="text-emerald-900/80 text-[11px]">
                    &ldquo;I built a scalable React &amp; Node.js platform.&rdquo;
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-[#F8F9FF] p-3 text-xs space-y-1">
                  <div className="font-semibold text-[#0B1026]">Speaking Feedback</div>
                  <div className="text-slate-600 text-[11px]">Clear structure • Natural pace (sample preview)</div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* SECTION 5: INTERACTIVE AI DEMO */}
      <section className="py-14 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto">
        <div className="rounded-3xl bg-white border border-slate-200 shadow-lg p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-[#0B1026]">Experience your first AI conversation.</h2>
              <p className="text-sm text-slate-600 mt-1">
                Select a conversation mode and click Try Now. Microphone access is only requested when you start.
              </p>
            </div>
            <span
              className={`text-xs px-3 py-1 rounded-full border font-medium shrink-0 ${
                backendAvailable
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-slate-200 bg-slate-50 text-slate-600"
              }`}
            >
              {backendAvailable === null
                ? "Checking local voice engine..."
                : backendAvailable
                ? "Local AI Engine Ready"
                : "Local Backend Offline (Preview Mode)"}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {DEMO_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setDemoMode(m.id)}
                className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-all ${
                  demoMode === m.id
                    ? "bg-[#6C3BFF] text-white border-[#6C3BFF] shadow-sm"
                    : "bg-[#F8F9FF] text-slate-700 border-slate-200 hover:border-[#6C3BFF]/40"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {!demoRunning ? (
              <button
                type="button"
                onClick={startDemo}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#6C3BFF] hover:bg-[#5B2EE8] text-white text-sm font-semibold"
              >
                <Mic className="h-4 w-4" /> Try Now
              </button>
            ) : (
              <button
                type="button"
                onClick={stopDemo}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold"
              >
                <Square className="h-4 w-4" /> Stop Conversation
              </button>
            )}
            <Link href="/voice" className="text-xs font-semibold text-[#6C3BFF] hover:underline">
              Open Full AI Voice Coach →
            </Link>
          </div>

          {demoStatus && (
            <div className="p-3.5 rounded-xl bg-[#F8F9FF] border border-slate-200 text-xs text-slate-700 flex items-center gap-2">
              {demoRunning ? <Mic className="h-4 w-4 text-[#6C3BFF]" /> : <MicOff className="h-4 w-4 text-slate-500" />}
              <span>{demoStatus}</span>
            </div>
          )}

          {demoTranscript.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-100">
              {demoTranscript.map((t, i) => (
                <div key={i} className="text-xs p-2.5 rounded-lg bg-[#F8F9FF]">
                  <strong className="text-[#6C3BFF]">{t.role}: </strong>
                  {t.text}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
