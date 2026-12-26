"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Briefcase,
  Camera,
  CheckCircle2,
  Compass,
  FileText,
  Languages,
  Mic,
  Sparkles,
  Volume2,
} from "lucide-react";

const FEATURES = [
  {
    title: "Real-Time AI Conversations",
    desc: "Practice natural two-way voice conversations on any topic with full-duplex barge-in and low-latency local TTS.",
    icon: Mic,
    span: "md:col-span-2",
    status: "Available",
  },
  {
    title: "AI Mock Interviews",
    desc: "Upload your CV and practice personalized interviews for your target job role with adaptive follow-ups.",
    icon: FileText,
    span: "md:col-span-1",
    status: "Available",
  },
  {
    title: "Instant Grammar Correction",
    desc: "Understand mistakes and learn natural, professional sentence formation without breaking call flow.",
    icon: Sparkles,
    span: "md:col-span-1",
    status: "Available",
  },
  {
    title: "Pronunciation Practice",
    desc: "Improve clarity, V/W & TH sounds, syllable stress, and speaking rhythm.",
    icon: Volume2,
    span: "md:col-span-1",
    status: "Available",
  },
  {
    title: "Hindi to English Coaching",
    desc: "Understand tricky grammar concepts in Hindi while building confidence to think in English.",
    icon: Languages,
    span: "md:col-span-1",
    status: "Available",
  },
  {
    title: "Personalized Learning",
    desc: "90-day roadmap and daily practice plans adapted to your goals and mistake history.",
    icon: Compass,
    span: "md:col-span-1",
    status: "Available",
  },
  {
    title: "Professional Communication",
    desc: "Prepare for daily standups, architecture discussions, client calls, and presentations.",
    icon: Briefcase,
    span: "md:col-span-1",
    status: "Available",
  },
  {
    title: "Progress Tracking",
    desc: "Review speaking duration, fluency indicators, vocabulary growth, and interview reports over time.",
    icon: BarChart3,
    span: "md:col-span-1",
    status: "Available",
  },
];

export function FeaturesAndInterviewSection() {
  return (
    <>
      {/* SECTION 6: FEATURES BENTO GRID */}
      <section id="features" className="py-16 md:py-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-10">
        <div className="max-w-2xl space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-[#6C3BFF]">Platform Capabilities</div>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0B1026] tracking-tight">
            Everything you need to communicate with confidence.
          </h2>
          <p className="text-base text-slate-600">
            Built for software developers, professionals, and job seekers who want practical speaking fluency.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className={`${f.span} group rounded-3xl bg-white border border-slate-200/90 p-6 shadow-sm hover:shadow-md hover:border-[#6C3BFF]/40 transition-all flex flex-col justify-between gap-4`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="h-11 w-11 rounded-2xl bg-[#6C3BFF]/10 text-[#6C3BFF] flex items-center justify-center group-hover:bg-[#6C3BFF] group-hover:text-white transition-colors">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                    {f.status}
                  </span>
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-lg font-bold text-[#0B1026]">{f.title}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{f.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* SECTION 7: AI INTERVIEW SHOWCASE (DARK NAVY) */}
      <section className="py-16 md:py-24 bg-[#0B1026] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#6C3BFF]/20 border border-[#8B5CF6]/30 text-[#A78BFA] text-xs font-semibold">
              AI Interview Studio
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
              Practice before the real interview.
            </h2>
            <p className="text-slate-300 text-base leading-relaxed">
              Upload your resume, select your target role and experience a personalized AI mock interview with
              realistic follow-up questions.
            </p>

            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm text-slate-200">
              {[
                "Resume-based questions",
                "Technical interviews",
                "Behavioral interviews",
                "Real-time follow-up questions",
                "Communication feedback",
                "Interview performance reports",
              ].map((cap) => (
                <li key={cap} className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#29E6B2] shrink-0" />
                  <span>{cap}</span>
                </li>
              ))}
            </ul>

            <div className="pt-2">
              <Link
                href="/ai-interview"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#6C3BFF] hover:bg-[#5B2EE8] text-white text-sm font-semibold shadow-lg shadow-[#6C3BFF]/30 transition-all"
              >
                Start My Mock Interview <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          {/* Interview Room Preview Card */}
          <div className="lg:col-span-7">
            <div className="rounded-3xl border border-white/10 bg-[#121836] p-5 sm:p-6 shadow-2xl space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3.5 text-xs">
                <div>
                  <div className="font-bold text-white">Senior Full Stack Developer</div>
                  <div className="text-slate-400">Section 3 of 6 • Technical Skills</div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-full bg-white/10 text-slate-200">Question 4 of 12</span>
                  <span className="px-2.5 py-1 rounded-full bg-[#6C3BFF]/30 text-[#C4B5FD] font-mono">18:42</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                <div className="sm:col-span-2 rounded-2xl bg-[#0B1026]/80 border border-white/10 p-5 space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-full bg-gradient-to-br from-[#6C3BFF] to-[#8B5CF6] flex items-center justify-center">
                      <Volume2 className="h-5 w-5 text-white" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-[#29E6B2]">Alex • AI Interviewer</div>
                      <div className="text-[11px] text-slate-400">Sample Interview Preview</div>
                    </div>
                  </div>
                  <p className="text-base font-medium text-white leading-relaxed">
                    &ldquo;How would you prevent two users from booking the same ticket at the same time?&rdquo;
                  </p>
                  <div className="flex items-center gap-1 h-5" aria-hidden="true">
                    {[10, 18, 12, 20, 14, 16, 8, 18, 12, 15].map((h, i) => (
                      <span key={i} style={{ height: h }} className="w-1 rounded-full bg-[#29E6B2]/80" />
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl bg-[#0B1026]/80 border border-white/10 p-4 flex flex-col items-center justify-center aspect-video sm:aspect-square text-center space-y-2">
                  <Camera className="h-7 w-7 text-slate-400" />
                  <span className="text-xs text-slate-300 font-medium">Candidate Camera</span>
                  <span className="text-[10px] text-emerald-400">Local Preview Only</span>
                </div>
              </div>

              <div className="rounded-2xl bg-white/5 border border-white/10 p-4 text-xs text-slate-300 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <span>
                  <strong className="text-[#29E6B2]">Feedback Preview:</strong> Evaluates concurrency control,
                  database locking, Redis atomic operations, and trade-offs.
                </span>
                <span className="text-[11px] text-slate-400 shrink-0 flex items-center gap-1">
                  <BookOpen className="h-3.5 w-3.5" /> Practice Estimate
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
