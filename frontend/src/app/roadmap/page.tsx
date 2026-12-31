"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Flame,
  Play,
  Rocket,
  Sparkles,
  Star,
  Target,
  Trophy,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

interface RoadmapItem {
  id: number;
  day_number: number;
  phase: string;
  title: string;
  focus_area: string;
  description: string;
  completed: boolean;
}

const PHASE_VISUALS = [
  {
    Icon: BookOpen,
    badge: "Build Your Foundation",
    tile: "from-violet-600 to-indigo-500 text-white",
    accent: "border-violet-500/30",
  },
  {
    Icon: Target,
    badge: "Practice Actively",
    tile: "from-sky-500 to-indigo-500 text-white",
    accent: "border-sky-500/25",
  },
  {
    Icon: Trophy,
    badge: "Achieve Mastery",
    tile: "from-amber-500 to-orange-500 text-white",
    accent: "border-amber-500/25",
  },
];

export default function RoadmapPage() {
  const [items, setItems] = useState<RoadmapItem[]>([]);
  const [openPhases, setOpenPhases] = useState<Record<string, boolean>>({});
  const [adaptNotice, setAdaptNotice] = useState<string | null>(null);
  const [adapting, setAdapting] = useState(false);

  const loadRoadmap = () => {
    apiFetch<RoadmapItem[]>("/api/roadmap")
      .then((data) => {
        setItems(data || []);
        if (data?.length) {
          const firstPhase = data[0].phase;
          setOpenPhases((prev) =>
            Object.keys(prev).length ? prev : { [firstPhase]: true },
          );
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadRoadmap();
  }, []);

  const toggleItem = async (id: number) => {
    try {
      const res = await apiFetch<{ id: number; completed: boolean }>(
        `/api/roadmap/${id}/toggle`,
        { method: "POST" },
      );
      setItems((prev) =>
        prev.map((i) => (i.id === id ? { ...i, completed: res.completed } : i)),
      );
    } catch {
      // ignore
    }
  };

  const adaptRoadmap = async () => {
    setAdapting(true);
    try {
      const res = await apiFetch<{
        adapted_days: number;
        focus_category: string | null;
      }>("/api/roadmap/adapt", { method: "POST" });
      setAdaptNotice(
        res.adapted_days > 0
          ? `Adapted ${res.adapted_days} upcoming days to focus on ${res.focus_category}.`
          : "No active mistakes to adapt yet.",
      );
      loadRoadmap();
    } finally {
      setAdapting(false);
    }
  };

  const grouped = useMemo(() => {
    const map = new Map<string, RoadmapItem[]>();
    for (const item of items) {
      const list = map.get(item.phase) || [];
      list.push(item);
      map.set(item.phase, list);
    }
    return Array.from(map.entries());
  }, [items]);

  const completedCount = items.filter((i) => i.completed).length;
  const totalDays = items.length || 90;
  const overallPct = Math.round((completedCount / totalDays) * 100);

  return (
    <main className="mx-auto max-w-7xl space-y-5 p-4 md:p-6">
      {/* Hero Banner */}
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

        <div className="relative z-10 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl space-y-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/30 bg-violet-500/15 px-3 py-1 text-xs font-medium text-violet-200">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
              Your 90-Day Plan
            </span>
            <h1 className="text-3xl font-extrabold tracking-tight text-white md:text-[2.5rem] leading-tight">
              90-Day{" "}
              <span className="bg-gradient-to-r from-violet-400 via-indigo-400 to-sky-400 bg-clip-text text-transparent">
                Personalized Learning Roadmap
              </span>
            </h1>
            <p className="text-xs text-slate-300 sm:text-sm">
              A step-by-step plan to build confidence and fluency with focused daily practice.
            </p>
          </div>

          <button
            type="button"
            disabled={adapting}
            onClick={() => void adaptRoadmap()}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-4 py-2.5 text-xs font-semibold text-white shadow-[0_0_20px_rgba(124,58,237,0.45)] hover:brightness-110 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            {adapting ? "Adapting..." : "Adapt to My Mistakes"}
          </button>
        </div>
      </header>

      {adaptNotice && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
          {adaptNotice}
        </div>
      )}

      {/* 4 Summary Metric Pills */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { Icon: Calendar, label: `${totalDays} Days`, sub: "Total Plan", tone: "text-violet-300 bg-violet-500/20" },
          { Icon: BarChart3, label: `${grouped.length || 3} Phases`, sub: "Structured Milestones", tone: "text-sky-300 bg-sky-500/20" },
          { Icon: Trophy, label: `${overallPct}% Done`, sub: "Overall Progress", tone: "text-amber-300 bg-amber-500/20" },
          { Icon: Flame, label: `${completedCount} / ${totalDays}`, sub: "Days Completed", tone: "text-orange-300 bg-orange-500/20" },
        ].map(({ Icon, label, sub, tone }) => (
          <div
            key={sub}
            className="flex items-center gap-3 rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-4 shadow-lg"
          >
            <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${tone}`}>
              <Icon className="h-5 w-5" />
            </div>
            <div>
              <div className="text-base font-extrabold text-white">{label}</div>
              <div className="text-[11px] text-slate-400">{sub}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Phase Timeline Cards */}
      <div className="relative space-y-5 lg:pl-7">
        {/* Vertical timeline rail */}
        <div
          aria-hidden
          className="pointer-events-none absolute bottom-6 left-2.5 top-6 hidden w-0.5 bg-gradient-to-b from-violet-500 via-sky-500 to-amber-500 lg:block"
        />

        {grouped.map(([phaseName, phaseItems], pIdx) => {
          const vis = PHASE_VISUALS[pIdx % PHASE_VISUALS.length];
          const PhaseIcon = vis.Icon;
          const phaseDone = phaseItems.filter((i) => i.completed).length;
          const allDone = phaseDone === phaseItems.length && phaseItems.length > 0;
          const isOpen = openPhases[phaseName] ?? pIdx === 0;
          const firstDay = phaseItems[0]?.day_number;
          const lastDay = phaseItems[phaseItems.length - 1]?.day_number;

          return (
            <section
              key={phaseName}
              className={`relative rounded-2xl border ${vis.accent} bg-[#10142f]/90 shadow-xl`}
            >
              {/* Timeline dot */}
              <span
                aria-hidden
                className="absolute -left-[22px] top-10 hidden h-3.5 w-3.5 rounded-full bg-violet-400 ring-4 ring-[#06091a] lg:block"
              />

              <div className="flex flex-col gap-4 p-5 md:flex-row">
                {/* Left Badge Tile */}
                <div className="flex shrink-0 flex-row items-center gap-3 md:w-44 md:flex-col md:justify-center md:rounded-2xl md:border md:border-white/10 md:bg-[#151a3c]/60 md:p-4 md:text-center">
                  <div
                    className={`grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br shadow-lg ${vis.tile}`}
                  >
                    <PhaseIcon className="h-7 w-7" />
                  </div>
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-white">
                      {vis.badge}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {phaseDone} / {phaseItems.length} done
                    </div>
                  </div>
                </div>

                {/* Right Phase Header & Days */}
                <div className="min-w-0 flex-1 space-y-3">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenPhases((prev) => ({
                        ...prev,
                        [phaseName]: !isOpen,
                      }))
                    }
                    className="flex w-full items-center justify-between gap-3 text-left"
                  >
                    <div>
                      <h2 className="text-base font-bold text-white md:text-lg">
                        {phaseName}{" "}
                        <span className="text-xs font-normal text-slate-400">
                          (Days {firstDay}–{lastDay})
                        </span>
                      </h2>
                      <p className="text-xs text-slate-400">
                        {phaseDone} of {phaseItems.length} lessons completed
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                          allDone
                            ? "bg-emerald-500/20 text-emerald-300"
                            : phaseDone > 0
                              ? "bg-sky-500/20 text-sky-300"
                              : "bg-white/10 text-slate-300"
                        }`}
                      >
                        {allDone ? "Completed" : phaseDone > 0 ? "In Progress" : "Ready"}
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 text-slate-400 transition-transform ${
                          isOpen ? "rotate-180 text-violet-300" : ""
                        }`}
                      />
                    </div>
                  </button>

                  {isOpen && (
                    <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                      {phaseItems.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => void toggleItem(item.id)}
                          className={`flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition ${
                            item.completed
                              ? "border-emerald-500/40 bg-emerald-500/10"
                              : "border-white/10 bg-[#0b0f26]/75 hover:border-violet-400/40"
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <CheckCircle2
                              className={`h-5 w-5 shrink-0 ${
                                item.completed
                                  ? "text-emerald-400"
                                  : "text-slate-600"
                              }`}
                            />
                            <div className="min-w-0">
                              <div className="truncate text-xs font-bold text-white sm:text-sm">
                                Day {item.day_number} – {item.title}
                              </div>
                              <p className="truncate text-[11px] text-slate-400">
                                {item.description}
                              </p>
                            </div>
                          </div>

                          <span
                            className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-semibold ${
                              item.completed
                                ? "bg-emerald-500/20 text-emerald-300"
                                : "border border-violet-400/35 bg-violet-600/25 text-violet-100"
                            }`}
                          >
                            {item.completed ? (
                              "Done"
                            ) : (
                              <>
                                Start <Play className="h-2.5 w-2.5 fill-current" />
                              </>
                            )}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </section>
          );
        })}
      </div>

      {/* Bottom Progress Bar Banner */}
      <footer className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-violet-500/25 bg-gradient-to-r from-violet-900/30 via-[#10142f] to-indigo-900/30 p-5 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-violet-600/25 text-sky-300">
            <Rocket className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-white">
              You&apos;re on the right track!
            </div>
            <div className="text-xs text-slate-400">
              Complete your daily lessons and build fluency step by step.
            </div>
          </div>
        </div>

        <div className="flex flex-1 flex-wrap items-center justify-end gap-4 min-w-[220px]">
          <div className="flex items-center gap-3 flex-1 max-w-xs">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-violet-500 to-sky-400 transition-all"
                style={{ width: `${overallPct}%` }}
              />
            </div>
            <span className="shrink-0 font-mono text-xs font-bold text-white">
              {completedCount} / {totalDays} Days
            </span>
          </div>
          <Link
            href="/reports"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-4 py-2 text-xs font-semibold text-white shadow-[0_0_16px_rgba(124,58,237,0.4)] hover:brightness-110"
          >
            View Progress <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </footer>
    </main>
  );
}
