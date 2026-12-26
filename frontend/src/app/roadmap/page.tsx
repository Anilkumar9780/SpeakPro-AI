"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Circle, Compass } from "lucide-react";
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

export default function RoadmapPage() {
  const [items, setItems] = useState<RoadmapItem[]>([]);
  const [phaseFilter, setPhaseFilter] = useState<string>("all");
  const [adaptNotice, setAdaptNotice] = useState<string | null>(null);

  const loadRoadmap = () => {
    apiFetch<RoadmapItem[]>("/api/roadmap")
      .then(setItems)
      .catch(() => {});
  };

  useEffect(() => {
    loadRoadmap();
  }, []);

  const toggleItem = async (id: number) => {
    const res = await apiFetch<{ id: number; completed: boolean }>(`/api/roadmap/${id}/toggle`, {
      method: "POST",
    });
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, completed: res.completed } : i)));
  };

  const phases = Array.from(new Set(items.map((i) => i.phase)));
  const visible = phaseFilter === "all" ? items : items.filter((i) => i.phase === phaseFilter);
  const completedCount = items.filter((i) => i.completed).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Compass className="h-6 w-6 text-indigo-400" /> 90-Day Personalized Learning Roadmap
          </h1>
          <p className="text-sm text-muted-foreground">
            {completedCount} of {items.length} days completed
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={async () => {
              const res = await apiFetch<{ adapted_days: number; focus_category: string | null }>("/api/roadmap/adapt", {
                method: "POST",
              });
              setAdaptNotice(
                res.adapted_days > 0
                  ? `Adapted ${res.adapted_days} upcoming days to focus on ${res.focus_category}.`
                  : "No active mistakes to adapt yet."
              );
              loadRoadmap();
            }}
            className="px-3 py-2 rounded-lg bg-indigo-500/15 text-indigo-400 text-xs font-medium hover:bg-indigo-500/25"
          >
            Adapt to My Mistakes
          </button>
          <select
            value={phaseFilter}
            onChange={(e) => setPhaseFilter(e.target.value)}
            className="px-3 py-2 rounded-lg bg-card border border-border text-xs"
          >
            <option value="all">All 90 Days</option>
            {phases.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
      </div>
      {adaptNotice && <p className="text-xs text-emerald-400">{adaptNotice}</p>}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {visible.map((item) => (
          <button
            key={item.id}
            onClick={() => toggleItem(item.id)}
            className={`text-left p-4 rounded-xl border transition-colors ${
              item.completed
                ? "border-emerald-500/30 bg-emerald-500/5"
                : "border-border bg-card hover:bg-muted/40"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-indigo-400">Day {item.day_number}</span>
              {item.completed ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              ) : (
                <Circle className="h-4 w-4 text-muted-foreground" />
              )}
            </div>
            <div className="text-sm font-medium mt-1">{item.title}</div>
            <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{item.description}</p>
          </button>
        ))}
      </div>
    </div>
  );
}
