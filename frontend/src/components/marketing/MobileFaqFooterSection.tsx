"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, Plus, Minus, Send, Star } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { PageReveal } from "@/components/PageReveal";

const TESTIMONIALS = [
  {
    name: "Rohit Sharma",
    role: "Software Engineer",
    initials: "RS",
    avatarBg: "from-indigo-500 to-violet-600",
    quote: "This platform boosted my interview confidence. Practicing real follow-up questions felt surprisingly natural.",
  },
  {
    name: "Priya Mehta",
    role: "Product Manager",
    initials: "PM",
    avatarBg: "from-emerald-500 to-teal-600",
    quote: "Simple, practical tool to polish spoken clarity and daily meeting communication skills.",
  },
  {
    name: "Amit Verma",
    role: "Full Stack Developer",
    initials: "AV",
    avatarBg: "from-violet-600 to-purple-700",
    quote: "Simple, effective, and super helpful — especially getting instant grammar fixes without breaking flow.",
  },
];

const FAQS = [
  {
    q: "How does the AI feedback work?",
    a: "It transcribes your voice locally with Faster-Whisper, generates natural replies via Ollama, and highlights grammar and phrasing improvements without interrupting your call flow.",
  },
  {
    q: "Can I use this for interview preparation?",
    a: "Yes. Upload your PDF or DOCX resume and practice Technical, HR, Behavioral, Full Stack, Frontend, Backend, DevOps, and System Design mock interviews with adaptive follow-up questions.",
  },
  {
    q: "Is there a free trial?",
    a: "Running SpeakPro locally on your computer is completely free with no paid APIs required.",
  },
  {
    q: "What devices are supported?",
    a: "Modern desktop and mobile web browsers are supported today, with dedicated mobile companion apps planned.",
  },
  {
    q: "Is my voice and resume data private?",
    a: "Yes. Speech recognition, LLM inference, TTS, and your SQLite progress database run locally on your machine.",
  },
];

export function MobileFaqFooterSection() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const year = new Date().getFullYear();

  return (
    <>
      {/* TESTIMONIALS: WHAT OUR USERS SAY */}
      <section className="py-16 md:py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-10">
        <PageReveal className="text-center max-w-2xl mx-auto space-y-2.5">
          <span className="inline-flex items-center px-3 py-1 rounded-full bg-violet-100 text-[#6C3BFF] text-[11px] font-bold uppercase tracking-widest">
            What Our Users Say
          </span>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0B1026] tracking-tight">
            Real people. Real results.
          </h2>
          <p className="text-xs text-slate-500">
            Sample learner feedback preview illustrating typical goals and outcomes.
          </p>
        </PageReveal>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 relative">
          {TESTIMONIALS.map((t, idx) => (
            <PageReveal key={t.name} delay={idx * 0.06} className="relative flex">
              <div className="w-full rounded-2xl bg-white border border-violet-100 hover:border-[#6C3BFF]/40 p-6 shadow-sm hover:shadow-md transition-all flex flex-col gap-4">
                <div className="flex items-center gap-3.5">
                  <div
                    className={`h-12 w-12 rounded-full bg-gradient-to-br ${t.avatarBg} text-white font-bold text-sm flex items-center justify-center shadow-md shrink-0`}
                    aria-hidden="true"
                  >
                    {t.initials}
                  </div>
                  <div>
                    <div className="text-sm font-bold text-[#0B1026]">{t.name}</div>
                    <div className="text-xs text-slate-500">{t.role}</div>
                  </div>
                </div>

                <div className="flex items-center gap-0.5 text-amber-400" aria-label="5 out of 5 stars">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star key={s} className="h-4 w-4 fill-amber-400 text-amber-400" />
                  ))}
                </div>

                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">&ldquo;{t.quote}&rdquo;</p>
              </div>

              {idx < TESTIMONIALS.length - 1 && (
                <ArrowRight
                  aria-hidden="true"
                  className="hidden md:block absolute -right-4 top-1/2 -translate-y-1/2 h-4 w-4 text-violet-300 z-10 pointer-events-none"
                />
              )}
            </PageReveal>
          ))}
        </div>
      </section>

      {/* SPLIT FAQ SECTION */}
      <section id="faq" className="py-16 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <PageReveal className="lg:col-span-5 space-y-4">
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-violet-100 text-[#6C3BFF] text-[11px] font-bold uppercase tracking-widest">
              Frequently Asked Questions
            </span>
            <h2 className="text-3xl font-extrabold text-[#0B1026] tracking-tight leading-tight">
              Got questions? We&apos;ve got answers.
            </h2>
            <p className="text-sm text-slate-600">
              Find quick answers to common questions about our platform.
            </p>
            <Link
              href="/features"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-gradient-to-r from-[#6C3BFF] to-[#8B5CF6] text-white text-xs font-semibold shadow-md shadow-[#6C3BFF]/25"
            >
              View All Features <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </PageReveal>

          <div className="lg:col-span-7 space-y-2.5">
            {FAQS.map((item, idx) => {
              const open = openIdx === idx;
              return (
                <div key={item.q} className="rounded-2xl bg-white border border-violet-100 overflow-hidden shadow-sm">
                  <button
                    type="button"
                    onClick={() => setOpenIdx(open ? null : idx)}
                    aria-expanded={open}
                    className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 text-sm font-semibold text-[#0B1026] hover:bg-violet-50/40 transition-colors"
                  >
                    <span>{item.q}</span>
                    {open ? (
                      <Minus className="h-4 w-4 text-[#6C3BFF] shrink-0" />
                    ) : (
                      <Plus className="h-4 w-4 text-slate-400 shrink-0" />
                    )}
                  </button>
                  {open && (
                    <div className="px-5 pb-4 text-xs sm:text-sm text-slate-600 leading-relaxed border-t border-violet-50 pt-3">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* DARK PURPLE WAVE FINAL CTA BANNER */}
      <section className="py-10 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto">
        <PageReveal
          className="relative rounded-3xl overflow-hidden text-white p-8 sm:p-10 shadow-2xl flex flex-col sm:flex-row items-center justify-between gap-6"
          style={{
            backgroundImage: "url('/dark-wave-banner-bg.png')",
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
        >
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[#070B22]/55" />
          <div className="relative z-10 flex items-center gap-4 text-center sm:text-left">
            <div className="h-12 w-12 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center shrink-0">
              <Send className="h-5 w-5 text-white" />
            </div>
            <div>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Start your journey today!</h2>
              <p className="text-sm text-slate-200 mt-0.5">Speak better. Achieve more.</p>
            </div>
          </div>

          <Link
            href="/voice"
            className="relative z-10 inline-flex items-center gap-2 px-6 py-3 rounded-full bg-white hover:bg-slate-100 text-[#0B1026] text-sm font-bold shadow-lg shrink-0 transition-colors"
          >
            Get Started Free <ArrowRight className="h-4 w-4" />
          </Link>
        </PageReveal>
      </section>

      {/* CLEAN WHITE FOOTER */}
      <footer className="border-t border-violet-100 bg-white mt-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col md:flex-row items-center justify-between gap-6">
          <Link href="/" className="flex items-center">
            <BrandLogo onDark={false} size="sm" />
          </Link>

          <nav className="flex flex-wrap items-center justify-center gap-6 text-xs font-medium text-slate-600">
            <Link href="/#home" className="hover:text-[#6C3BFF]">Home</Link>
            <Link href="/#features" className="hover:text-[#6C3BFF]">Features</Link>
            <Link href="/#pricing" className="hover:text-[#6C3BFF]">Pricing</Link>
            <Link href="/#faq" className="hover:text-[#6C3BFF]">FAQ</Link>
            <Link href="/contact" className="hover:text-[#6C3BFF]">Contact</Link>
          </nav>

          <div className="text-[11px] text-slate-500">
            © {year} SpeakPro • Code Logic Flex
          </div>
        </div>
      </footer>
    </>
  );
}
