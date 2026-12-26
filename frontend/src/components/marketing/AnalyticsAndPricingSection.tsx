"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Flame, Sparkles, TrendingUp, Clock, MessageCircle } from "lucide-react";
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
import { PageReveal } from "@/components/PageReveal";

const SAMPLE_WEEKLY_DATA = [
  { day: "Mon", accuracy: 74 },
  { day: "Tue", accuracy: 81 },
  { day: "Wed", accuracy: 79 },
  { day: "Thu", accuracy: 86 },
  { day: "Fri", accuracy: 91 },
  { day: "Sat", accuracy: 88 },
  { day: "Sun", accuracy: 95 },
];

export function AnalyticsAndPricingSection() {
  const [waitlistMsg, setWaitlistMsg] = useState<string | null>(null);

  return (
    <>
      {/* PROGRESS & ANALYTICS SHOWCASE */}
      <section className="py-16 md:py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <PageReveal className="rounded-3xl bg-gradient-to-br from-violet-100/70 via-white to-purple-50 border border-violet-100 p-6 sm:p-10 shadow-sm grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-4 space-y-4">
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-violet-100 text-[#6C3BFF] text-[10px] font-bold uppercase tracking-wider">
              Track Progress
            </span>
            <h2 className="text-3xl font-extrabold text-[#0B1026] tracking-tight leading-tight">
              See how far you&apos;ve come.
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Visualize your improvement with detailed insights and analytics.
            </p>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-gradient-to-r from-[#6C3BFF] to-[#8B5CF6] text-white text-xs font-semibold shadow-md shadow-[#6C3BFF]/25"
            >
              View Detailed Analytics <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="lg:col-span-8 rounded-2xl bg-white border border-violet-100 shadow-lg p-5 space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: "Practice Time", val: "109 min", icon: Clock, color: "text-[#6C3BFF] bg-violet-50" },
                { label: "Avg/Session", val: "42 words", icon: MessageCircle, color: "text-blue-600 bg-blue-50" },
                { label: "Accuracy", val: "92%", icon: TrendingUp, color: "text-emerald-600 bg-emerald-50" },
                { label: "Streak", val: "7 days", icon: Flame, color: "text-amber-600 bg-amber-50" },
              ].map(({ label, val, icon: Icon, color }) => (
                <div key={label} className="rounded-xl bg-[#F8F7FF] border border-violet-100/70 p-3 flex items-center gap-2.5">
                  <div className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${color}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-[#0B1026] leading-tight">{val}</div>
                    <div className="text-[10px] text-slate-500 truncate">{label}</div>
                  </div>
                </div>
              ))}
            </div>

            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={SAMPLE_WEEKLY_DATA} margin={{ top: 10, right: 10, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="lightPurpleArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#7C3AED" stopOpacity={0.38} />
                      <stop offset="95%" stopColor="#7C3AED" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#ede9fe" vertical={false} />
                  <XAxis dataKey="day" stroke="#64748b" fontSize={11} axisLine={false} tickLine={false} />
                  <YAxis stroke="#94a3b8" fontSize={11} domain={[60, 100]} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(v: number) => [`${v}%`, "Accuracy"]}
                    contentStyle={{
                      backgroundColor: "#0B1026",
                      border: "1px solid rgba(139,92,246,0.45)",
                      borderRadius: "12px",
                      color: "#FFFFFF",
                      fontSize: "12px",
                      boxShadow: "0 12px 28px rgba(11,16,38,0.28)",
                    }}
                    itemStyle={{ color: "#29E6B2", fontWeight: 700 }}
                    labelStyle={{ color: "#C4B5FD", fontWeight: 600 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="accuracy"
                    name="Accuracy %"
                    stroke="#6C3BFF"
                    strokeWidth={3}
                    fill="url(#lightPurpleArea)"
                    dot={{ r: 4, fill: "#FFFFFF", stroke: "#6C3BFF", strokeWidth: 2 }}
                    activeDot={{ r: 6, fill: "#6C3BFF", stroke: "#FFFFFF", strokeWidth: 2 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </PageReveal>
      </section>

      {/* PRICING */}
      <section id="pricing" className="py-16 md:py-20 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto space-y-10">
        <PageReveal className="text-center max-w-2xl mx-auto space-y-2.5">
          <div className="text-[11px] font-bold uppercase tracking-widest text-[#6C3BFF]">
            Flexible Pricing
          </div>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0B1026] tracking-tight">
            Choose a plan that grows with you.
          </h2>
          <p className="text-sm text-slate-600">
            Run locally for free today. Paid cloud/sync plans below are proposed introductory tiers.
          </p>
        </PageReveal>

        {waitlistMsg && (
          <div className="max-w-xl mx-auto p-3.5 rounded-2xl bg-violet-100 border border-violet-200 text-center text-xs font-medium text-[#0B1026]">
            {waitlistMsg}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
          {PRICING_CONFIG.map((plan, idx) => {
            const isEnterprise = idx === 2;
            const isPro = plan.highlighted;
            return (
              <PageReveal key={plan.id} delay={idx * 0.06} className="flex">
                <div
                  className={`w-full rounded-3xl p-7 flex flex-col justify-between gap-6 transition-all ${
                    isEnterprise
                      ? "bg-[#0B1026] text-white border border-white/10 shadow-2xl"
                      : isPro
                      ? "bg-white text-[#0B1026] border-2 border-[#6C3BFF] shadow-xl shadow-[#6C3BFF]/15"
                      : "bg-white text-[#0B1026] border border-violet-100 shadow-sm"
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-lg font-bold">{plan.name}</h3>
                      {plan.badge && (
                        <span
                          className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${
                            isPro
                              ? "bg-[#6C3BFF] text-white"
                              : isEnterprise
                              ? "bg-white/10 text-slate-200"
                              : "bg-violet-50 text-[#6C3BFF]"
                          }`}
                        >
                          {plan.badge}
                        </span>
                      )}
                    </div>

                    <div className="flex items-baseline gap-1">
                      <span className="text-4xl font-extrabold">₹{plan.monthlyPriceInr}</span>
                      <span className={`text-xs ${isEnterprise ? "text-slate-400" : "text-slate-500"}`}>
                        /month
                      </span>
                    </div>

                    <ul className="space-y-2.5 pt-2">
                      {plan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2 text-xs">
                          <Check
                            className={`h-4 w-4 shrink-0 ${
                              isEnterprise ? "text-[#29E6B2]" : "text-[#6C3BFF]"
                            }`}
                          />
                          <span className={isEnterprise ? "text-slate-200" : "text-slate-700"}>{feat}</span>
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
                      className={`w-full py-2.5 rounded-full text-xs font-semibold transition-all ${
                        isPro
                          ? "bg-gradient-to-r from-[#6C3BFF] to-[#8B5CF6] text-white shadow-md shadow-[#6C3BFF]/30"
                          : isEnterprise
                          ? "bg-white/10 hover:bg-white/20 text-white border border-white/15"
                          : "bg-violet-50 hover:bg-violet-100 text-[#0B1026] border border-violet-200"
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5 inline mr-1" />
                      {plan.ctaLabel}
                    </button>
                  ) : (
                    <Link
                      href={plan.ctaHref || "/voice"}
                      className="w-full py-2.5 rounded-full bg-white hover:bg-violet-50 text-[#0B1026] border border-violet-200 text-xs font-semibold text-center transition-colors"
                    >
                      {plan.ctaLabel}
                    </Link>
                  )}
                </div>
              </PageReveal>
            );
          })}
        </div>
      </section>
    </>
  );
}
