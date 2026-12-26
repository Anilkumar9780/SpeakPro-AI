"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown, Mic, Smartphone, Sparkles } from "lucide-react";

const FAQS = [
  {
    q: "What is FlexSpeak AI?",
    a: "FlexSpeak AI is a local-first AI English communication coach and mock interview platform developed under Code Logic Flex. It helps you practice spoken English, grammar, pronunciation, and job interviews.",
  },
  {
    q: "How does the AI voice coach work?",
    a: "It captures your speech via Web Audio API AudioWorklet, detects speech with Silero VAD, transcribes locally with Faster-Whisper, generates natural replies via Ollama, and speaks back using Kokoro neural TTS.",
  },
  {
    q: "Can I practice English as a beginner?",
    a: "Yes. Alex adapts to your comfort level, allows natural thinking pauses without interrupting, and supports simple English or Hindi explanations when requested.",
  },
  {
    q: "Does FlexSpeak support Hindi?",
    a: "Yes. It understands Hinglish and mixed Hindi-English speech, and can explain grammar corrections in Hindi while encouraging you to speak in English.",
  },
  {
    q: "Can I prepare for technical interviews?",
    a: "Yes. The dedicated AI Interview Studio supports Technical, Full Stack, Frontend, Backend, DevOps, AI/ML, System Design, HR, and Behavioral interviews with adaptive follow-up questions.",
  },
  {
    q: "Can I upload my own resume?",
    a: "Yes. You can upload PDF or DOCX resumes up to 10 MB. FlexSpeak extracts your skills and projects locally to personalize your interview questions.",
  },
  {
    q: "Is FlexSpeak free?",
    a: "Yes, running FlexSpeak AI locally on your computer is free with no paid APIs required. Proposed Plus and Pro cloud/sync tiers are currently waitlist-only.",
  },
  {
    q: "Is my voice recorded?",
    a: "By default, voice recordings are not saved to disk unless you explicitly enable recording in settings or run a local mic test.",
  },
  {
    q: "Is my personal data secure?",
    a: "Yes. Speech recognition, LLM inference, TTS, and your SQLite learning database run locally on your machine without mandatory cloud uploads.",
  },
  {
    q: "Can I use FlexSpeak on mobile?",
    a: "Dedicated Android and iOS companion apps are Coming Soon. Today, you can access the responsive web interface from modern browsers.",
  },
  {
    q: "Can I cancel my subscription?",
    a: "No paid subscriptions are active yet. When paid plans launch, you will be able to cancel anytime.",
  },
];

export function MobileFaqFooterSection() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const year = new Date().getFullYear();

  return (
    <>
      {/* SECTION 13: MOBILE APP SHOWCASE */}
      <section className="py-16 md:py-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="rounded-3xl bg-white border border-slate-200 shadow-lg p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#6C3BFF]/10 text-[#6C3BFF] text-xs font-semibold">
              <Smartphone className="h-3.5 w-3.5" /> Mobile Companion
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0B1026] tracking-tight">
              Your English coach, wherever you go.
            </h2>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Practice daily 5-minute warm-ups, review grammar mistakes, and connect to your local FlexSpeak AI engine over Wi-Fi.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <span className="px-4 py-2.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700">
                Android App • Coming Soon
              </span>
              <span className="px-4 py-2.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700">
                iOS App • Coming Soon
              </span>
            </div>
          </div>

          <div className="lg:col-span-6 flex justify-center">
            <div className="w-72 rounded-[36px] border-4 border-[#0B1026] bg-[#0B1026] text-white p-4 shadow-2xl space-y-4">
              <div className="w-16 h-1.5 rounded-full bg-white/20 mx-auto" />
              <div className="rounded-2xl bg-[#121836] p-4 space-y-3">
                <div className="text-xs text-slate-400">Good evening!</div>
                <div className="text-sm font-bold">Ready for daily speaking?</div>
                <div className="rounded-xl bg-[#6C3BFF] p-3 flex items-center justify-between">
                  <span className="text-xs font-semibold">Start AI Voice Call</span>
                  <Mic className="h-4 w-4" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5 text-[11px]">
                <div className="rounded-xl bg-[#121836] p-3 space-y-1">
                  <div className="text-slate-400">Daily Practice</div>
                  <div className="font-bold text-[#29E6B2]">15 / 30 min</div>
                </div>
                <div className="rounded-xl bg-[#121836] p-3 space-y-1">
                  <div className="text-slate-400">Interview Prep</div>
                  <div className="font-bold text-white">Section 3/6</div>
                </div>
              </div>
              <div className="rounded-xl bg-[#121836] p-3 text-[11px] text-slate-300 flex items-center gap-2">
                <Sparkles className="h-3.5 w-3.5 text-[#29E6B2] shrink-0" />
                <span>Personalized feedback synced locally</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 14: FAQ */}
      <section id="faq" className="py-16 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto space-y-8">
        <div className="text-center space-y-2">
          <div className="text-xs font-bold uppercase tracking-wider text-[#6C3BFF]">FAQ</div>
          <h2 className="text-3xl font-extrabold text-[#0B1026] tracking-tight">Frequently Asked Questions</h2>
        </div>

        <div className="space-y-3">
          {FAQS.map((item, idx) => {
            const open = openIdx === idx;
            return (
              <div key={item.q} className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenIdx(open ? null : idx)}
                  aria-expanded={open}
                  className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 text-sm font-semibold text-[#0B1026] hover:bg-slate-50/70"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 text-slate-500 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
                  />
                </button>
                {open && (
                  <div className="px-5 pb-4 text-sm text-slate-600 leading-relaxed border-t border-slate-100 pt-3">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* SECTION 15: FINAL CTA */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="rounded-3xl bg-gradient-to-br from-[#0B1026] via-[#1B1445] to-[#6C3BFF] text-white p-8 sm:p-14 text-center space-y-6 shadow-2xl">
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
            Your next conversation starts here.
          </h2>
          <p className="text-slate-200 max-w-xl mx-auto text-sm sm:text-base">
            Build the confidence to speak English at work, in interviews and in everyday life.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3.5 pt-2">
            <Link
              href="/voice"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-white text-[#0B1026] hover:bg-slate-100 text-sm font-bold shadow-lg"
            >
              Start Speaking Free <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/ai-interview"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 text-sm font-semibold"
            >
              Try AI Interview
            </Link>
          </div>
        </div>
      </section>

      {/* SECTION 16: FOOTER */}
      <footer className="border-t border-slate-200 bg-white mt-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-2 md:grid-cols-5 gap-8 text-sm">
          <div className="col-span-2 md:col-span-1 space-y-3">
            <img src="/flexspeak-logo.png" alt="FlexSpeak AI" className="h-8 w-auto object-contain" />
            <p className="text-xs text-slate-500 leading-relaxed">
              Local-first AI English communication coach and mock interview studio.
            </p>
          </div>

          <div className="space-y-2.5">
            <div className="font-bold text-[#0B1026] text-xs uppercase tracking-wider">Product</div>
            <ul className="space-y-2 text-xs text-slate-600">
              <li><Link href="/voice" className="hover:text-[#6C3BFF]">AI Voice Coach</Link></li>
              <li><Link href="/ai-interview" className="hover:text-[#6C3BFF]">AI Interview</Link></li>
              <li><Link href="/features" className="hover:text-[#6C3BFF]">Features</Link></li>
              <li><Link href="/pricing" className="hover:text-[#6C3BFF]">Pricing</Link></li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <div className="font-bold text-[#0B1026] text-xs uppercase tracking-wider">Company</div>
            <ul className="space-y-2 text-xs text-slate-600">
              <li><Link href="/about" className="hover:text-[#6C3BFF]">About Us</Link></li>
              <li><Link href="/contact" className="hover:text-[#6C3BFF]">Contact</Link></li>
              <li><Link href="/about#careers" className="hover:text-[#6C3BFF]">Careers</Link></li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <div className="font-bold text-[#0B1026] text-xs uppercase tracking-wider">Resources</div>
            <ul className="space-y-2 text-xs text-slate-600">
              <li><Link href="/#faq" className="hover:text-[#6C3BFF]">Help Center</Link></li>
              <li><Link href="/features" className="hover:text-[#6C3BFF]">Product Guide</Link></li>
              <li><Link href="/#faq" className="hover:text-[#6C3BFF]">FAQ</Link></li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <div className="font-bold text-[#0B1026] text-xs uppercase tracking-wider">Legal</div>
            <ul className="space-y-2 text-xs text-slate-600">
              <li><Link href="/privacy" className="hover:text-[#6C3BFF]">Privacy Policy</Link></li>
              <li><Link href="/terms" className="hover:text-[#6C3BFF]">Terms and Conditions</Link></li>
              <li><Link href="/privacy#cookies" className="hover:text-[#6C3BFF]">Cookie Policy</Link></li>
            </ul>
          </div>
        </div>

        <div className="border-t border-slate-100 py-5 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>© {year} FlexSpeak AI.</span>
          <span>A product by Code Logic Flex.</span>
        </div>
      </footer>
    </>
  );
}
