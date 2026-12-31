"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Lightbulb,
  Play,
  RefreshCw,
  Star,
  Trash2,
  Wrench,
  XCircle,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { apiFetch } from "@/lib/api";

interface MistakeItem {
  id: number;
  category: string;
  original_sentence: string;
  corrected_sentence: string;
  professional_sentence: string | null;
  explanation_en: string;
  explanation_hi: string | null;
  occurrences: number;
  mastered: boolean;
}

export default function MistakesPage() {
  const [mistakes, setMistakes] = useState<MistakeItem[]>([]);
  const [catFilter, setCatFilter] = useState("all");
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const loadMistakes = useCallback(async () => {
    try {
      const data = await apiFetch<MistakeItem[]>("/api/mistakes");
      setMistakes(data || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadMistakes();
  }, [loadMistakes]);

  const categories = useMemo(
    () => Array.from(new Set(mistakes.map((m) => m.category).filter(Boolean))),
    [mistakes],
  );

  const filtered = useMemo(
    () =>
      catFilter === "all"
        ? mistakes
        : mistakes.filter((m) => m.category === catFilter),
    [mistakes, catFilter],
  );

  const totalMistakes = mistakes.length;
  const fixedCount = mistakes.filter((m) => m.mastered).length;
  const accuracyPct = totalMistakes
    ? Math.round((fixedCount / totalMistakes) * 100)
    : null;

  const chartData = useMemo(() => {
    const map = new Map<string, { category: string; total: number; fixed: number }>();
    for (const m of mistakes) {
      const key = m.category || "general";
      const cur = map.get(key) || { category: key, total: 0, fixed: 0 };
      cur.total += m.occurrences || 1;
      if (m.mastered) cur.fixed += m.occurrences || 1;
      map.set(key, cur);
    }
    return Array.from(map.values());
  }, [mistakes]);

  const topCategory = useMemo(() => {
    if (!chartData.length) return null;
    return chartData.slice().sort((a, b) => b.total - a.total)[0];
  }, [chartData]);

  const toggleMaster = async (id: number) => {
    await apiFetch(`/api/mistakes/${id}/master`, { method: "POST" });
    await loadMistakes();
  };

  const removeMistake = async (id: number) => {
    await apiFetch(`/api/mistakes/${id}`, { method: "DELETE" });
    await loadMistakes();
  };

  return (
    <main className="mx-auto max-w-7xl space-y-5 p-4 md:p-6">
      {/* Top Hero Banner */}
      <header className="relative overflow-hidden rounded-3xl border border-violet-500/25 bg-[#0c1029] p-6 md:p-7 shadow-2xl">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-20 -left-16 h-64 w-64 rounded-full bg-violet-600/25 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute right-0 top-0 h-full w-1/2 bg-gradient-to-l from-indigo-900/35 to-transparent"
        />
        <div className="pointer-events-none absolute inset-0 hidden lg:block">
          <img
            src="/interview-hero-robot.jpg"
            alt=""
            className="h-full w-full object-cover object-right opacity-90"
            style={{
              maskImage:
                "linear-gradient(to left, rgba(0,0,0,1) 38%, rgba(0,0,0,0.45) 56%, rgba(0,0,0,0) 70%)",
              WebkitMaskImage:
                "linear-gradient(to left, rgba(0,0,0,1) 38%, rgba(0,0,0,0.45) 56%, rgba(0,0,0,0) 70%)",
            }}
          />
        </div>

        <div className="relative z-10 max-w-2xl space-y-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/30 bg-violet-500/15 px-3 py-1 text-xs font-medium text-violet-200">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
            Learn from Mistakes
          </span>
          <h1 className="text-3xl font-extrabold tracking-tight text-white md:text-[2.5rem] leading-tight">
            Mistake History{" "}
            <span className="bg-gradient-to-r from-violet-400 via-indigo-400 to-sky-400 bg-clip-text text-transparent">
              &amp; Revision
            </span>
          </h1>
          <p className="text-xs text-slate-300 sm:text-sm">
            Review your recurring mistakes, understand the rules, and revise to speak more naturally.
          </p>
        </div>
      </header>

      {/* 4 KPI Stat Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          {
            label: "Total Mistakes",
            value: String(totalMistakes),
            sub: `${totalMistakes - fixedCount} pending`,
            Icon: XCircle,
            iconTone: "bg-rose-500/20 text-rose-400 ring-rose-400/30",
          },
          {
            label: "Fixed / Mastered",
            value: String(fixedCount),
            sub: totalMistakes ? `${accuracyPct}% resolved` : "Start revising",
            Icon: CheckCircle2,
            iconTone: "bg-emerald-500/20 text-emerald-400 ring-emerald-400/30",
          },
          {
            label: "Mastery Rate",
            value: accuracyPct == null ? "—" : `${accuracyPct}%`,
            sub: "Marked mastered",
            Icon: BarChart3,
            iconTone: "bg-violet-500/20 text-violet-300 ring-violet-400/30",
          },
          {
            label: "Top Category",
            value: topCategory ? topCategory.category : "—",
            sub: topCategory ? `${topCategory.total} occurrences` : "No data yet",
            Icon: Calendar,
            iconTone: "bg-sky-500/20 text-sky-300 ring-sky-400/30",
          },
        ].map((kpi) => (
          <article
            key={kpi.label}
            className="flex items-center gap-3.5 rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-4 shadow-lg"
          >
            <div className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ring-1 ${kpi.iconTone}`}>
              <kpi.Icon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-400">
                {kpi.label}
              </div>
              <div className="truncate text-xl font-extrabold capitalize text-white">
                {kpi.value}
              </div>
              <div className="text-[10px] text-slate-400">{kpi.sub}</div>
            </div>
          </article>
        ))}
      </div>

      {/* Row 2: Mistake Breakdown Chart | Quick Insights */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-5 shadow-lg lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-bold text-white md:text-base">
              <BarChart3 className="h-4 w-4 text-violet-400" />
              Mistakes by Category
            </h2>
            <span className="text-xs text-slate-400">Real captured counts</span>
          </div>

          {chartData.length === 0 ? (
            <div className="flex h-48 items-center justify-center rounded-xl border border-white/10 bg-[#0b0f26]/60 text-xs text-slate-400">
              No mistakes recorded yet. Practice in AI Voice Coach or Grammar Checker to populate trends.
            </div>
          ) : (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="category" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0e122c",
                      borderColor: "rgba(139,92,246,0.4)",
                      borderRadius: "12px",
                      color: "#fff",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="total" name="Seen" fill="#a855f7" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="fixed" name="Mastered" fill="#38bdf8" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <aside className="flex flex-col justify-between gap-4 rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-5 shadow-lg lg:col-span-4">
          <div className="space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-bold text-white">
              <Lightbulb className="h-4 w-4 text-amber-400" />
              Quick Insights
            </h3>
            <ul className="space-y-2.5 text-xs text-slate-200">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <span>
                  {fixedCount} of {totalMistakes} recorded mistakes marked mastered.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" />
                <span>
                  {topCategory
                    ? `Top focus area: "${topCategory.category}" (${topCategory.total}×).`
                    : "Complete a speaking or grammar turn to surface focus areas."}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                <span>Revise recurring errors in Daily Practice or Roadmap.</span>
              </li>
            </ul>
          </div>

          <Link
            href="/reports"
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-4 py-2.5 text-xs font-semibold text-white shadow-[0_0_18px_rgba(124,58,237,0.4)] hover:brightness-110"
          >
            View Detailed Report <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </aside>
      </div>

      {/* Row 3: Recent Mistakes Table | Revision Tools */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        <section className="rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-5 shadow-lg lg:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-white md:text-base">
              Recent Mistakes
            </h2>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="rounded-xl border border-white/10 bg-[#0b0f26] px-3 py-1.5 text-xs text-slate-200 outline-none focus:border-violet-400"
            >
              <option value="all">All Categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 p-10 text-center text-xs text-slate-400">
              No mistakes recorded yet. Practice in AI Voice Coach or Grammar Checker to populate your revision list.
            </div>
          ) : (
            <div className="space-y-2.5">
              {filtered.map((m) => {
                const open = expandedId === m.id;
                return (
                  <article
                    key={m.id}
                    className="overflow-hidden rounded-xl border border-white/10 bg-[#0b0f26]/75"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 text-xs">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-violet-500/20 px-2.5 py-0.5 text-[10px] font-bold uppercase text-violet-200">
                            {m.category}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {m.occurrences}× seen
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              m.mastered
                                ? "bg-emerald-500/15 text-emerald-300"
                                : "bg-amber-500/15 text-amber-300"
                            }`}
                          >
                            {m.mastered ? (
                              <>
                                <CheckCircle2 className="h-3 w-3" /> Fixed
                              </>
                            ) : (
                              <>
                                <Clock className="h-3 w-3" /> Pending
                              </>
                            )}
                          </span>
                        </div>
                        <p className="truncate text-rose-300 line-through">
                          {m.original_sentence}
                        </p>
                        <p className="truncate font-semibold text-emerald-300">
                          {m.corrected_sentence}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setExpandedId(open ? null : m.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-violet-400/35 bg-violet-500/15 px-3 py-1.5 font-semibold text-violet-200 hover:bg-violet-500/25"
                        >
                          <Play className="h-2.5 w-2.5 fill-current" /> Review
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleMaster(m.id)}
                          title={m.mastered ? "Unmark mastered" : "Mark mastered"}
                          className={`rounded-lg border p-1.5 ${
                            m.mastered
                              ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                              : "border-white/10 text-slate-400 hover:text-white"
                          }`}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void removeMistake(m.id)}
                          title="Delete"
                          className="rounded-lg border border-white/10 p-1.5 text-rose-400 hover:bg-rose-500/10"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {open && (
                      <div className="space-y-1.5 border-t border-white/10 bg-[#13183b]/70 p-3.5 text-xs">
                        {m.professional_sentence && (
                          <p className="text-sky-300">
                            <strong>Professional:</strong> {m.professional_sentence}
                          </p>
                        )}
                        {m.explanation_en && (
                          <p className="text-slate-200">{m.explanation_en}</p>
                        )}
                        {m.explanation_hi && (
                          <p className="rounded-lg bg-violet-500/10 p-2 text-violet-200">
                            {m.explanation_hi}
                          </p>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Revision Tools */}
        <aside className="rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-5 shadow-lg lg:col-span-4 space-y-3">
          <h3 className="flex items-center gap-2 text-sm font-bold text-white">
            <Wrench className="h-4 w-4 text-sky-400" />
            Revision Tools
          </h3>
          {[
            {
              href: "/voice",
              title: "Practice Again",
              sub: "Revisit mistakes in voice mode",
              Icon: Play,
              tone: "bg-violet-500/20 text-violet-300",
            },
            {
              href: "/grammar",
              title: "Grammar Tips",
              sub: "Check and learn sentence rules",
              Icon: BookOpen,
              tone: "bg-sky-500/20 text-sky-300",
            },
            {
              href: "/vocabulary",
              title: "Quick Quiz",
              sub: "Test yourself on vocabulary",
              Icon: RefreshCw,
              tone: "bg-emerald-500/20 text-emerald-300",
            },
            {
              href: "/challenges",
              title: "Confidence Drill",
              sub: "60-second impromptu speaking",
              Icon: BarChart3,
              tone: "bg-amber-500/20 text-amber-300",
            },
          ].map(({ href, title, sub, Icon, tone }) => (
            <Link
              key={href}
              href={href}
              className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0b0f26]/75 p-3 transition hover:border-violet-400/40"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${tone}`}>
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-xs font-bold text-white">{title}</div>
                  <div className="truncate text-[10px] text-slate-400">{sub}</div>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
            </Link>
          ))}
        </aside>
      </div>
    </main>
  );
}
