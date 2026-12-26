"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Briefcase,
  Globe,
  GraduationCap,
  MessageSquare,
  Mic,
  TrendingUp,
  Users,
} from "lucide-react";
import { PageReveal } from "@/components/PageReveal";

const STEPS = [
  {
    num: "1",
    title: "Choose your goal",
    desc: "Pick job interviews, office meetings, or everyday English practice.",
    icon: Mic,
    iconBg: "bg-violet-100 text-[#6C3BFF]",
  },
  {
    num: "2",
    title: "Start speaking",
    desc: "Hold natural, hands-free voice calls with Alex — no typing needed.",
    icon: MessageSquare,
    iconBg: "bg-blue-100 text-blue-600",
  },
  {
    num: "3",
    title: "Track your growth",
    desc: "Review grammar fixes, fluency scores, and daily streak insights.",
    icon: TrendingUp,
    iconBg: "bg-emerald-100 text-emerald-600",
  },
];

const SITUATIONS = [
  { title: "Job Interviews", desc: "Technical & HR prep", icon: Briefcase, bg: "bg-blue-100 text-blue-600" },
  { title: "Business Meetings", desc: "Standups & updates", icon: Users, bg: "bg-emerald-100 text-emerald-600" },
  { title: "Daily Conversations", desc: "Natural small talk", icon: MessageSquare, bg: "bg-violet-100 text-[#6C3BFF]" },
  { title: "Presentations", desc: "Clear storytelling", icon: Globe, bg: "bg-amber-100 text-amber-600" },
  { title: "Education & Exams", desc: "Structured speaking", icon: GraduationCap, bg: "bg-indigo-100 text-indigo-600" },
];

export function CoachesAndBeforeAfterSection() {
  return (
    <div className="relative overflow-hidden bg-gradient-to-b from-[#F6F5FF] via-white to-[#F6F5FF]">
      {/* 3 SIMPLE STEPS + PERSON ILLUSTRATION */}
      <section id="how-it-works" className="pt-16 pb-0 md:pt-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
          {/* Left: Heading + 3 Step Cards */}
          <div className="lg:col-span-9 space-y-8 pb-8 lg:pb-14">
            <PageReveal className="text-center lg:text-left space-y-2.5">
              <span className="flex items-center w-[300px] mx-auto justify-center px-3 py-1 rounded-full bg-gradient-to-r from-[#6C3BFF] to-[#8B5CF6] text-white text-[11px] font-bold uppercase tracking-widest">
                Get Started in 3 Simple Steps
              </span>
              <h2 className="flex items-center justify-center text-3xl sm:text-4xl font-extrabold text-[#0B1026] tracking-tight">
                Three steps to better communication.
              </h2>
            </PageReveal>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
              {STEPS.map((st, idx) => {
                const Icon = st.icon;
                return (
                  <PageReveal key={st.num} delay={idx * 0.06} className="relative flex">
                    <div className="w-full rounded-2xl bg-white border border-violet-100 hover:border-[#6C3BFF]/40 p-5 pt-7 shadow-sm hover:shadow-md transition-all text-center space-y-3 relative">
                      <div className="h-9 w-9 rounded-full bg-gradient-to-br from-[#6C3BFF] to-[#8B5CF6] text-white text-xs font-extrabold flex items-center justify-center shadow-md shadow-[#6C3BFF]/30 absolute -top-4 left-1/2 -translate-x-1/2">
                        {st.num}
                      </div>
                      <div className={`h-10 w-10 rounded-xl flex items-center justify-center mx-auto ${st.iconBg}`}>
                        <Icon className="h-5 w-5" />
                      </div>
                      <h3 className="text-[20px] font-bold text-[#0B1026]">{st.title}</h3>
                      <p className="text-[13px] text-slate-600 leading-relaxed">{st.desc}</p>
                    </div>
                    {idx < STEPS.length - 1 && (
                      <ArrowRight
                        aria-hidden="true"
                        className="hidden font-bold  md:block absolute -right-6 top-1/2 -translate-y-1/2 h-6 w-6 text-violet-400 z-10"
                      />
                    )}
                  </PageReveal>
                );
              })}
            </div>
          </div>

          {/* Right: Friendly Person Illustration ("You've got this!") flush on divider */}
          <PageReveal delay={0.12} className="lg:col-span-3 flex justify-center lg:justify-end self-end">
            <img
              src="/coach-person.png"
              alt="Smiling learner giving a thumbs up with a You've got this message"
              className="w-64 sm:w-72 lg:w-[320px] max-w-none h-auto object-contain select-none drop-shadow-[0_12px_24px_rgba(108,59,255,0.14)]"
            />
          </PageReveal>
        </div>
      </section>

      {/* SITUATIONS ROW */}
      <section className="pt-8 pb-16 md:pb-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-8 border-t border-violet-100/70">
        <PageReveal className="text-center max-w-2xl mx-auto space-y-2">
          <span className="inline-flex items-center px-3 py-1 rounded-full bg-violet-100/80 text-[#6C3BFF] text-[11px] font-bold uppercase tracking-widest">
            Built For Every Scenario
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#7e808a] tracking-tight">
            A speaking partner for every situation.
          </h2>
          <p className="text-xs sm:text-sm text-slate-600">
            Practice realistic conversations for work, interviews, travel, and everyday life.
          </p>
        </PageReveal>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 relative">
          {SITUATIONS.map(({ title, desc, icon: Icon, bg }, idx) => (
            <PageReveal key={title} delay={idx * 0.04} className="relative flex">
              <Link
                href="/voice"
                className="w-full h-full rounded-2xl bg-white border border-violet-100 hover:border-[#6C3BFF]/45 p-5 shadow-sm hover:shadow-md flex flex-col items-center text-center gap-2.5 transition-all hover:-translate-y-0.5"
              >
                <div className={`h-11 w-11 rounded-xl flex items-center justify-center ${bg}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <div className="text-sm font-bold text-[#0B1026]">{title}</div>
                <div className="text-[11px] text-slate-500">{desc}</div>
              </Link>
              {idx < SITUATIONS.length - 1 && (
                <ArrowRight
                  aria-hidden="true"
                  className="hidden lg:block absolute -right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-violet-300 z-10 pointer-events-none"
                />
              )}
            </PageReveal>
          ))}
        </div>
      </section>
    </div>
  );
}
