"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Check, Flame, Sparkles } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { PRICING_CONFIG } from "@/lib/pricingConfig";

const SAMPLE_WEEKLY_DATA = [
  { day: "Mon", minutes: 14, accuracy: 71 },
  { day: "Tue", minutes: 22, accuracy: 74 },
  { day: "Wed", minutes: 18, accuracy: 76 },
  { day: "Thu", minutes: 28, accuracy: 79 },
  { day: "Fri", minutes: 32, accuracy: 82 },
  { day: "Sat", minutes: 25, accuracy: 84 },
  { day: "Sun", minutes: 30, accuracy: 86 },
];

export function AnalyticsAndPricingSection() {
  const [yearly, setYearly] = useState(false);
  const [waitlistMsg, setWaitlistMsg] = useState<string | null>(null);

  return (
    <>
      {/* SECTION 11: PROGRESS & ANALYTICS SHOWCASE */}
      <section className="py-16 md:py-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="text-xs font-bold uppercase tracking-wider text-[#6C3BFF]">
              Progress &amp; Analytics
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0B1026] tracking-tight">
              See how far you&apos;ve come.
            </h2>
            <p className="text-sm text-slate-600">
              Track speaking duration, vocabulary learned, grammar accuracy estimates, speaking pace, and interview readiness.
            </p>
          </div>
          <span className="text-[11px] font-semibold px-3 py-1 rounded-full bg-white border border-slate-200 text-slate-600 self-start">
            Sample Analytics Preview
          </span>
        </div>

        <div className="rounded-3xl bg-white border border-slate-200 shadow-lg p-6 sm:p-8 space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            {[
              ["Speaking Practice", "169 min", "This week (sample)"],
              ["Vocabulary Learned", "42 words", "Spaced repetition"],
              ["Grammar Improvement", "+15%", "Clean sentence rate"],
              ["Speaking Pace", "118 WPM", "Steady rhythm"],
              ["Learning Streak", "7 days", "Daily 30-min goal"],
            ].map(([label, val, sub]) => (
              <div key={label} className="rounded-2xl bg-[#F8F9FF] border border-slate-100 p-4 space-y-1">
                <div className="text-xs text-slate-500">{label}</div>
                <div className="text-xl font-extrabold text-[#0B1026]">{val}</div>
                <div className="text-[11px] text-[#6C3BFF] font-medium flex items-center gap-1">
                  {label === "Learning Streak" && <Flame className="h-3 w-3 text-amber-500" />}
                  {sub}
                </div>
              </div>
            ))}
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={SAMPLE_WEEKLY_DATA}>
                <defs>
                  <linearGradient id="flexSpeakPurple" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6C3BFF" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#6C3BFF" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="day" stroke="#64748b" fontSize={12} />
                <YAxis stroke="#64748b" fontSize={12} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="minutes"
                  name="Speaking Minutes"
                  stroke="#6C3BFF"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#flexSpeakPurple)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* SECTION 12: PRICING */}
      <section id="pricing" className="py-16 md:py-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-10">
        <div className="text-center max-w-2xl mx-auto space-y-4">
          <div className="text-xs font-bold uppercase tracking-wider text-[#6C3BFF]">
            Proposed Introductory Plans
          </div>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0B1026] tracking-tight">
            Choose a plan that grows with you.
          </h2>
          <p className="text-sm text-slate-600">
            Local desktop usage is free to run on your own machine. Paid cloud/sync plans below are proposed introductory tiers.
          </p>

          <div className="inline-flex items-center gap-2 p-1 rounded-full bg-white border border-slate-200 shadow-sm">
            <button
              type="button"
              onClick={() => setYearly(false)}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                !yearly ? "bg-[#6C3BFF] text-white" : "text-slate-600"
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setYearly(true)}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                yearly ? "bg-[#6C3BFF] text-white" : "text-slate-600"
              }`}
            >
              Yearly (Save 20%)
            </button>
          </div>
        </div>

        {waitlistMsg && (
          <div className="max-w-xl mx-auto p-3.5 rounded-2xl bg-[#6C3BFF]/10 border border-[#6C3BFF]/25 text-center text-xs font-medium text-[#0B1026]">
            {waitlistMsg}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
          {PRICING_CONFIG.map((plan) => {
            const price = yearly ? plan.yearlyPriceInr : plan.monthlyPriceInr;
            return (
              <div
                key={plan.id}
                className={`rounded-3xl p-7 flex flex-col justify-between gap-6 transition-all ${
                  plan.highlighted
                    ? "bg-[#0B1026] text-white border-2 border-[#6C3BFF] shadow-2xl shadow-[#6C3BFF]/20"
                    : "bg-white text-[#0B1026] border border-slate-200 shadow-sm"
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-lg font-bold">{plan.name}</h3>
                    {plan.badge && (
                      <span
                        className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${
                          plan.highlighted
                            ? "bg-[#6C3BFF] text-white"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {plan.badge}
                      </span>
                    )}
                  </div>

                  <div className="flex items-baseline gap-1">
                    <span className="text-4xl font-extrabold">₹{price}</span>
                    <span className={`text-xs ${plan.highlighted ? "text-slate-400" : "text-slate-500"}`}>
                      /month
                    </span>
                  </div>

                  <p className={`text-xs leading-relaxed ${plan.highlighted ? "text-slate-300" : "text-slate-600"}`}>
                    {plan.description}
                  </p>

                  <ul className="space-y-2.5 pt-2">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2 text-xs">
                        <Check className={`h-4 w-4 shrink-0 ${plan.highlighted ? "text-[#29E6B2]" : "text-[#6C3BFF]"}`} />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {plan.isWaitlist ? (
                  <button
                    type="button"
                    onClick={() =>
                      setWaitlistMsg(
                        `${plan.name} waitlist noted! Paid billing is not active yet—enjoy full local practice free today.`
                      )
                    }
                    className={`w-full py-3 rounded-xl text-sm font-semibold transition-all ${
                      plan.highlighted
                        ? "bg-[#6C3BFF] hover:bg-[#5B2EE8] text-white"
                        : "bg-[#F8F9FF] hover:bg-slate-100 text-[#0B1026] border border-slate-200"
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5 inline mr-1.5" />
                    {plan.ctaLabel}
                  </button>
                ) : (
                  <Link
                    href={plan.ctaHref || "/voice"}
                    className="w-full py-3 rounded-xl bg-[#6C3BFF] hover:bg-[#5B2EE8] text-white text-sm font-semibold text-center transition-all"
                  >
                    {plan.ctaLabel}
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}
