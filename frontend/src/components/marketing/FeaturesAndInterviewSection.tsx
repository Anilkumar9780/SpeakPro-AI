"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Compass,
  Mic,
  Sparkles,
  Target,
  Clock,
  HelpCircle,
  TrendingUp,
} from "lucide-react";
import { PageReveal } from "@/components/PageReveal";

const FEATURES = [
  {
    title: "Real-Time AI Conversation",
    desc: "Speak on any topic and get instant feedback like a real coach.",
    icon: Mic,
    iconBg: "bg-violet-100 text-[#6C3BFF]",
    href: "/voice",
  },
  {
    title: "AI Detailed Feedback",
    desc: "Get insights on fluency, grammar, and pronunciation.",
    icon: Sparkles,
    iconBg: "bg-emerald-100 text-emerald-600",
    href: "/grammar",
  },
  {
    title: "All Skill Levels",
    desc: "From beginner to advanced — practice at your own pace.",
    icon: BookOpen,
    iconBg: "bg-blue-100 text-blue-600",
    href: "/roadmap",
  },
  {
    title: "Various Scenarios",
    desc: "Job interviews, daily talks, presentations and more.",
    icon: Target,
    iconBg: "bg-amber-100 text-amber-600",
    href: "/conversation",
  },
  {
    title: "Personalized Coaching",
    desc: "Get custom tips to improve faster and smarter.",
    icon: Compass,
    iconBg: "bg-indigo-100 text-indigo-600",
    href: "/daily-practice",
  },
  {
    title: "Track Your Progress",
    desc: "See your improvement with beautiful analytics.",
    icon: BarChart3,
    iconBg: "bg-teal-100 text-teal-600",
    href: "/dashboard",
  },
];

export function FeaturesAndInterviewSection() {
  return (
    <>
      {/* FEATURES GRID (Light lavender/white) */}
      <section id="features" className="py-16 md:py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-10">
        <PageReveal className="text-center max-w-2xl mx-auto space-y-2.5">
          <div className="flex items-center w-[250px] mx-auto justify-center px-3 py-1 rounded-full bg-gradient-to-r from-[#6C3BFF] to-[#8B5CF6] text-white text-[11px] font-bold uppercase tracking-widest">
            Why Choose SpeakPro
          </div>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0B1026] tracking-tight">
            Everything you need to communicate with confidence.
          </h2>
          <p className="text-sm sm:text-base text-slate-600 font-semibold">
            Powerful tools to practice, improve and achieve your goals.
          </p>
        </PageReveal>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {FEATURES.map((f, idx) => {
            const Icon = f.icon;
            return (
              <PageReveal key={f.title} delay={idx * 0.04}>
                <Link
                  href={f.href}
                  className="group h-full rounded-2xl bg-white border border-violet-100 hover:border-[#6C3BFF]/40 p-5 shadow-sm hover:shadow-md transition-all flex items-center justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className={`h-10 w-10 rounded-xl font-bold flex items-center justify-center ${f.iconBg}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-[20px] font-bold text-[#0B1026]">{f.title}</h3>
                      <p className="text-[13px] font-semibold text-slate-600 mt-1 leading-relaxed">{f.desc}</p>
                    </div>
                  </div>
                  <span className="h-8 w-8 rounded-full border border-slate-200 group-hover:border-[#6C3BFF] group-hover:bg-[#6C3BFF] group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </Link>
              </PageReveal>
            );
          })}
        </div>
      </section>

      {/* DARK NAVY CONTRAST BAND: PRACTICE MODE */}
      <section
        id="practice"
        className="relative py-16 md:py-15 overflow-hidden text-white"
        style={{
          backgroundImage: "url('/dark-wave-banner-bg.png')",
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[#070B22]/65"
        />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <PageReveal className="lg:col-span-5 space-y-5">
            <span className="inline-flex items-center px-3 py-1  rounded-full bg-gradient-to-r from-[#6C3BFF] to-[#8B5CF6] border border-[#8B5CF6]/40 text-[#C4B5FD] text-[11px] font-bold uppercase tracking-wider">
              Practice Mode
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
              Practice before the real interview.
            </h2>
            <p className="text-slate-300 text-xl sm:text-base leading-relaxed">
              Build confidence with realistic conversations, fluent responses and AI-powered feedback.
            </p>
            <ul className="space-y-2.5 text-sm text-slate-200">
              {["Multiple topics & scenarios", "Resume-personalized follow-ups", "Track your progress"].map((item) => (
                <li key={item} className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 text-[#29E6B2] shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <div className="pt-2">
              <Link
                href="/ai-interview"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-gradient-to-r from-[#6C3BFF] to-[#8B5CF6] hover:brightness-110 text-white text-sm font-semibold shadow-lg shadow-[#6C3BFF]/40 transition-all"
              >
                Start Practicing Now <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </PageReveal>

          {/* Dark Glass Session Card with Circular Score Ring */}
          <PageReveal className="lg:col-span-7" delay={0.08}>
            <div className="rounded-3xl bg-[#0F1538]/85 border w-[563px] h-[319px] border-white/15 backdrop-blur-xl p-6 ml-[140px] shadow-2xl space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-gradient-to-br from-[#6C3BFF] to-[#8B5CF6] flex items-center justify-center">
                    <Mic className="h-5 w-5 text-white" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-white">Your Practice Session</div>
                    <div className="text-xs text-slate-400">Interview Preparation</div>
                  </div>
                </div>
                <span className="text-xs font-bold px-3 py-1 rounded-full bg-[#29E6B2]/15 border border-[#29E6B2]/35 text-[#29E6B2]">
                  Score 92% ↗
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
                <div className="sm:col-span-8 space-y-4">
                  <div className="flex items-center gap-1.5 h-12" aria-hidden="true">
                    {[16, 28, 22, 40, 26, 36, 18, 44, 30, 24, 38, 20, 32, 16, 28, 18].map((h, i) => (
                      <span
                        key={i}
                        style={{ height: h }}
                        className="w-1.5 rounded-full bg-gradient-to-t from-[#6C3BFF] to-[#A78BFA]"
                      />
                    ))}
                  </div>
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#29E6B2]/15 border border-[#29E6B2]/30 text-xs font-medium text-[#29E6B2]">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Excellent! Keep going.
                  </div>
                </div>

                <div className="sm:col-span-4 flex justify-center">
                  <div className="h-28 w-28 rounded-full border-[8px] border-[#29E6B2] bg-[#070B20] flex flex-col items-center justify-center shadow-[0_0_25px_-5px_rgba(41,230,178,0.45)]">
                    <span className="text-2xl font-extrabold text-white">92%</span>
                    <span className="text-[10px] text-[#29E6B2] font-semibold">Sample Est.</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 pt-1">
                {[
                  { label: "Time", val: "2:45", icon: Clock },
                  { label: "Questions", val: "12", icon: HelpCircle },
                  { label: "Accuracy", val: "92%", icon: TrendingUp },
                ].map(({ label, val, icon: Icon }) => (
                  <div key={label} className="rounded-xl bg-white/5 border border-white/10 p-3 flex items-center gap-2.5">
                    <Icon className="h-4 w-4 text-[#A78BFA] shrink-0" />
                    <div>
                      <div className="text-sm font-bold text-white leading-tight">{val}</div>
                      <div className="text-[10px] text-slate-400">{label}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </PageReveal>
        </div>
      </section>
    </>
  );
}
