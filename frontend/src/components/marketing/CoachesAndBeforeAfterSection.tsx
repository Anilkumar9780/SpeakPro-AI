"use client";

import React, { useState } from "react";
import { Play, Volume2 } from "lucide-react";
import { API_BASE } from "@/lib/api";

const STEPS = [
  {
    num: "01",
    title: "Choose your goal.",
    desc: "Select spoken English, professional communication or interview preparation.",
  },
  {
    num: "02",
    title: "Start speaking.",
    desc: "Have a natural voice conversation with your AI coach.",
  },
  {
    num: "03",
    title: "Learn and improve.",
    desc: "Review personalized feedback and practice again.",
  },
];

const COACHES = [
  {
    name: "Alex",
    role: "Friendly Conversation Partner",
    desc: "Patient, curious companion for everyday spoken English and natural confidence building.",
    status: "Available",
    voice: "am_adam",
    color: "from-[#6C3BFF] to-[#8B5CF6]",
    initials: "AX",
  },
  {
    name: "Emma",
    role: "English Teacher",
    desc: "Clear grammar explanations, gentle corrections, and Hindi-friendly coaching.",
    status: "Available",
    voice: "af_heart",
    color: "from-emerald-500 to-teal-600",
    initials: "EM",
  },
  {
    name: "James",
    role: "Technical Interviewer",
    desc: "Realistic architecture, React, Node.js, Python, and system design interview follow-ups.",
    status: "Available",
    voice: "am_michael",
    color: "from-slate-700 to-slate-900",
    initials: "JM",
  },
  {
    name: "Sophia",
    role: "HR Interviewer",
    desc: "Behavioral STAR-method coaching, strengths & weaknesses, and salary discussions.",
    status: "Coming Soon",
    voice: "af_bella",
    color: "from-rose-500 to-pink-600",
    initials: "SP",
  },
  {
    name: "Daniel",
    role: "Business Communication Coach",
    desc: "Client meetings, sprint updates, executive summaries, and diplomatic disagreements.",
    status: "Coming Soon",
    voice: "am_adam",
    color: "from-amber-500 to-orange-600",
    initials: "DN",
  },
];

export function CoachesAndBeforeAfterSection() {
  const [showHindi, setShowHindi] = useState(true);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [ttsNote, setTtsNote] = useState<string | null>(null);

  const playVoiceSample = async (id: string, text: string, voice = "af_heart") => {
    setPlayingId(id);
    setTtsNote(null);
    try {
      const res = await fetch(`${API_BASE}/api/tts/speak`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, speed: 1.0, voice }),
      });
      if (!res.ok) throw new Error("Local TTS unavailable");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.onended = () => {
        URL.revokeObjectURL(url);
        setPlayingId(null);
      };
      await audio.play();
    } catch {
      setPlayingId(null);
      setTtsNote("Start the local backend to hear Kokoro TTS audio playback.");
    }
  };

  return (
    <>
      {/* SECTION 8: HOW IT WORKS */}
      <section id="how-it-works" className="py-16 md:py-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-12">
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-[#6C3BFF]">Simple Workflow</div>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0B1026] tracking-tight">
            Three steps to better communication.
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 relative">
          {STEPS.map((st) => (
            <div
              key={st.num}
              className="rounded-3xl bg-white border border-slate-200 p-6 shadow-sm space-y-3 relative"
            >
              <span className="inline-block text-xs font-extrabold px-3 py-1 rounded-full bg-[#6C3BFF]/10 text-[#6C3BFF]">
                Step {st.num}
              </span>
              <h3 className="text-xl font-bold text-[#0B1026]">{st.title}</h3>
              <p className="text-sm text-slate-600 leading-relaxed">{st.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* SECTION 9: MEET YOUR AI COACHES */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-10">
        <div className="max-w-2xl space-y-2">
          <div className="text-xs font-bold uppercase tracking-wider text-[#6C3BFF]">AI Personas</div>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0B1026] tracking-tight">
            A speaking partner for every situation.
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {COACHES.map((c) => (
            <div
              key={c.name}
              className="rounded-2xl bg-white border border-slate-200 p-5 shadow-sm flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div
                    className={`h-12 w-12 rounded-2xl bg-gradient-to-br ${c.color} text-white font-bold flex items-center justify-center shadow-md`}
                  >
                    {c.initials}
                  </div>
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                      c.status === "Available"
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-slate-50 text-slate-500 border-slate-200"
                    }`}
                  >
                    {c.status}
                  </span>
                </div>
                <div>
                  <h3 className="font-bold text-[#0B1026]">{c.name}</h3>
                  <div className="text-xs font-medium text-[#6C3BFF]">{c.role}</div>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{c.desc}</p>
              </div>

              {c.status === "Available" && (
                <button
                  type="button"
                  onClick={() =>
                    playVoiceSample(c.name, `Hi, I'm ${c.name}, your ${c.role}. Let's practice together.`, c.voice)
                  }
                  className="w-full py-2 rounded-xl border border-slate-200 hover:border-[#6C3BFF]/40 text-xs font-semibold text-[#0B1026] inline-flex items-center justify-center gap-1.5"
                >
                  <Play className="h-3.5 w-3.5 text-[#6C3BFF]" />
                  {playingId === c.name ? "Playing..." : "Preview Voice"}
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* SECTION 10: BEFORE AND AFTER */}
      <section className="py-16 md:py-24 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto">
        <div className="rounded-3xl bg-white border border-slate-200 shadow-lg p-6 sm:p-10 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#6C3BFF]">Grammar &amp; Phrasing</div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0B1026] mt-1">
                Small corrections. Better conversations.
              </h2>
            </div>

            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showHindi}
                  onChange={(e) => setShowHindi(e.target.checked)}
                />
                Hindi explanation
              </label>
              <button
                type="button"
                onClick={() =>
                  playVoiceSample(
                    "before-after",
                    "I have been working with React for three years. Or professionally: I have three years of hands-on experience with React."
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#6C3BFF] text-white text-xs font-semibold"
              >
                <Volume2 className="h-3.5 w-3.5" /> {playingId === "before-after" ? "Playing..." : "Listen"}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4 space-y-1.5">
              <span className="text-[11px] font-bold uppercase text-rose-700">Before</span>
              <p className="text-sm font-medium text-rose-950">
                &ldquo;I am working in React since three years.&rdquo;
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-1.5">
              <span className="text-[11px] font-bold uppercase text-emerald-700">After</span>
              <p className="text-sm font-medium text-emerald-950">
                &ldquo;I have been working with React for three years.&rdquo;
              </p>
            </div>
            <div className="rounded-2xl border border-[#6C3BFF]/25 bg-[#6C3BFF]/5 p-4 space-y-1.5">
              <span className="text-[11px] font-bold uppercase text-[#6C3BFF]">Professional Version</span>
              <p className="text-sm font-medium text-[#0B1026]">
                &ldquo;I have three years of hands-on experience with React.&rdquo;
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-[#F8F9FF] border border-slate-200 p-4 space-y-2 text-xs text-slate-700">
            <div>
              <strong>Grammar Tip:</strong> Use the present perfect continuous (<em>have been working ... for</em>) for
              an activity that started in the past and continues today.
            </div>
            {showHindi && (
              <div className="pt-1 border-t border-slate-200/70 text-slate-800">
                <strong>Hindi Explanation:</strong> जब कोई काम पहले शुरू हुआ था और अभी भी जारी है, तब इस tense का इस्तेमाल करते हैं।
              </div>
            )}
            {ttsNote && <div className="text-amber-600">{ttsNote}</div>}
          </div>
        </div>
      </section>
    </>
  );
}
