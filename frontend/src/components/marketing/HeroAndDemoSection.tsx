"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, CheckCircle2, Mic, Play, TrendingUp } from "lucide-react";

function BrandBadges() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-7 md:gap-10">
      {/* Google */}
      <span className="inline-flex items-center text-[17px] font-bold tracking-tight select-none" aria-label="Google">
        <span className="text-[#4285F4]">G</span>
        <span className="text-[#EA4335]">o</span>
        <span className="text-[#FBBC05]">o</span>
        <span className="text-[#4285F4]">g</span>
        <span className="text-[#34A853]">l</span>
        <span className="text-[#EA4335]">e</span>
      </span>

      {/* Microsoft */}
      <span className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-slate-600 select-none" aria-label="Microsoft">
        <svg viewBox="0 0 21 21" className="h-4 w-4 shrink-0" aria-hidden="true">
          <rect x="1" y="1" width="9" height="9" fill="#F25022" />
          <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
          <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
          <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
        </svg>
        <span>Microsoft</span>
      </span>

      {/* Meta */}
      <span className="inline-flex items-center gap-1.5 text-[15px] font-bold text-[#0866FF] select-none" aria-label="Meta">
        <svg viewBox="0 0 36 24" fill="none" className="h-4 w-6 shrink-0" aria-hidden="true">
          <path
            d="M10.2 5C6.8 5 4 8.2 4 12.2c0 3.7 2.4 6.8 5.6 6.8 2.4 0 4.3-1.4 6.3-4.6l2.1-3.4 2.1 3.4c2 3.2 3.9 4.6 6.3 4.6 3.2 0 5.6-3.1 5.6-6.8C32 8.2 29.2 5 25.8 5c-2.5 0-4.6 1.5-6.8 4.8L18 11.4l-1-1.6C14.8 6.5 12.7 5 10.2 5Z"
            stroke="#0866FF"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span className="text-[#1C2B33]">Meta</span>
      </span>

      {/* Amazon */}
      <span className="inline-flex flex-col items-center leading-none select-none" aria-label="Amazon">
        <span className="text-[15px] font-extrabold text-[#111827] tracking-tight">amazon</span>
        <svg viewBox="0 0 64 12" fill="none" className="w-12 h-2.5 -mt-0.5" aria-hidden="true">
          <path
            d="M6 3c14 8 34 8 50 1"
            stroke="#FF9900"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M52 1.5l5.5 2-2.5 5"
            stroke="#FF9900"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>

      {/* NVIDIA */}
      <span className="inline-flex items-center gap-1.5 text-[14px] font-black tracking-wide text-[#111827] select-none" aria-label="NVIDIA">
        <span className="h-4 w-5 rounded-sm bg-[#76B900] flex items-center justify-center shrink-0" aria-hidden="true">
          <svg viewBox="0 0 20 14" fill="none" className="h-3 w-4">
            <path
              d="M2 7c3-4 8-5 14-2-4 0-7 2-8 4 2 1 5 1 8-1-3 3-8 4-14-1Z"
              fill="#FFFFFF"
            />
          </svg>
        </span>
        <span>NVIDIA</span>
      </span>
    </div>
  );
}

export function HeroAndDemoSection() {
  return (
    <section
      id="home"
      className="relative overflow-hidden pt-28 pb-0 md:pt-32 md:pb-0 px-4 sm:px-6 lg:px-8"
      style={{
        backgroundImage: "url('/hero-light-wave-bg.png')",
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
    >
      {/* Soft top-left readability fade */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-white/70 via-white/30 to-violet-100/15"
      />
      {/* Seamless bottom melt into the #F6F5FF page background (removes hard edge) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-b from-transparent via-[#F6F5FF]/70 to-[#F6F5FF]"
      />

      {/* Decorative subtle 3D mic on far right for large screens */}
      <img
        src="/flexspeak-hero-mic.png"
        alt=""
        aria-hidden="true"
        className="pointer-events-none hidden xl:block absolute -right-16 top-16 w-[360px] opacity-35 mix-blend-multiply rounded-3xl select-none"
      />

      <div className="relative z-10 max-w-7xl mx-auto space-y-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Column */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-6 space-y-6"
          >
            <h1 className="text-4xl sm:text-5xl lg:text-[56px] font-extrabold tracking-tight text-[#0B1026] leading-[1.08]">
              Speak <span className="text-[#6C3BFF]">confidently.</span>
              <br />
              Interview <span className="text-[#6C3BFF]">better.</span>
              <br />
              Grow faster.
            </h1>

            <p className="text-base sm:text-lg text-slate-600 max-w-lg leading-relaxed">
              Practice real conversations, get instant AI feedback, and improve your communication skills with confidence.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <Link
                href="/voice"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-gradient-to-r from-[#6C3BFF] to-[#8B5CF6] hover:brightness-105 text-white text-sm font-semibold shadow-lg shadow-[#6C3BFF]/30 transition-all"
              >
                <span className="h-5 w-5 rounded-full bg-white/20 flex items-center justify-center">
                  <Play className="h-2.5 w-2.5 fill-white text-white ml-0.5" />
                </span>
                Start Free Practice <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/ai-interview"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-white/90 hover:bg-white text-[#0B1026] border border-violet-200 text-sm font-semibold shadow-sm transition-all"
              >
                <Play className="h-3.5 w-3.5 fill-[#0B1026] text-[#0B1026]" /> Watch Demo
              </Link>
            </div>

            <div className="flex items-center gap-3 pt-1">
              <div className="flex -space-x-2">
                {["bg-violet-500", "bg-indigo-500", "bg-emerald-500", "bg-amber-500"].map((bg, i) => (
                  <span
                    key={i}
                    className={`h-7 w-7 rounded-full border-2 border-white ${bg} text-[10px] font-bold text-white flex items-center justify-center`}
                  >
                    {["A", "R", "P", "S"][i]}
                  </span>
                ))}
              </div>
              <span className="text-xs font-medium text-slate-600">
                Built for <strong className="text-[#0B1026]">developers &amp; professionals</strong> — 100% local AI
              </span>
            </div>
          </motion.div>

          {/* Right Column: Floating White Glass Live Practice Card */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.08 }}
            className="lg:col-span-6 flex justify-center lg:justify-end"
          >
            <div className="relative w-full max-w-[460px] rounded-3xl bg-white/95 backdrop-blur-xl border border-violet-100 shadow-[0_24px_60px_-15px_rgba(108,59,255,0.22)] p-5 sm:p-6 pt-9 space-y-5 mt-4">
              {/* Floating Top-Left Pill Tab overlapping card border (matches reference) */}
              <div className="absolute -top-5 left-5 inline-flex items-center gap-3 px-4 py-2 rounded-full bg-white border border-violet-100 shadow-lg shadow-violet-200/50">
                <span className="inline-flex items-center gap-1.5 text-[#0B1026] text-xs font-bold">
                  <span className="h-5 w-5 rounded-full bg-gradient-to-br from-[#6C3BFF] to-[#8B5CF6] text-white flex items-center justify-center">
                    <Mic className="h-3 w-3" />
                  </span>
                  Live Practice
                </span>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-600">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" /> AI Coach Active
                </span>
              </div>

              {/* Purple Mic Circle + Animated Waveform */}
              <div className="flex items-center gap-2 px-2 py-1 rounded-2xl ">
                <motion.div
                  animate={{ scale: [1, 1.07, 1] }}
                  transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
                  className="h-14 w-14 rounded-full bg-gradient-to-br from-[#6C3BFF] to-[#8B5CF6] text-white flex items-center justify-center shadow-lg shadow-[#6C3BFF]/30 shrink-0"
                >
                  <Mic className="h-8 w-8" />
                </motion.div>

                <div className="flex-1 flex items-center justify-center gap-1 h-12" aria-hidden="true">
                  {[14, 26, 18, 38, 24, 42, 30, 36, 20, 32, 22, 14, 28, 16].map((h, i) => (
                    <motion.span
                      key={i}
                      animate={{ height: [h * 0.4, h, h * 0.45] }}
                      transition={{ duration: 1.05, repeat: Infinity, delay: i * 0.06 }}
                      className="w-2 rounded-full bg-gradient-to-t from-[#6C3BFF] to-[#A78BFA]"
                    />
                  ))}
                </div>
              </div>

              {/* Coach Hint */}
              <div className="rounded-2xl bg-gradient-to-t from-[#8b65ff] to-[#d4c4fe] px-4 py-3 text-xs text-slate-700 font-bold ">
                &ldquo;Great! Try to speak a bit more naturally.&rdquo;
              </div>

              {/* Good Fluency Card */}
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-emerald-50/80 border border-emerald-200/70 px-4 py-3">
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-[#0B1026]">Good fluency!</div>
                    <div className="text-[11px] text-slate-600">Your confidence is improving.</div>
                  </div>
                </div>
                <TrendingUp className="h-5 w-5 text-emerald-600 shrink-0" />
              </div>
            </div>
          </motion.div>
        </div>

        {/* Trust / Ecosystem Pill Bar */}
        <div className="rounded-2xl w-[90%] mx-auto bg-white/85 backdrop-blur-md border  border-violet-100 shadow-sm px-6 py-4 flex flex-col md:flex-row items-center justify-center gap-4 md:gap-10">
          <span className="text-sm font-bold whitespace-nowrap">
            Prepare for interviews at top teams
          </span>
          <BrandBadges />
        </div>
      </div>
    </section>
  );
}
