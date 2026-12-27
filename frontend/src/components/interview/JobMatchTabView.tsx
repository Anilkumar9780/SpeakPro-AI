"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BarChart3,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  FileText,
  Loader2,
  MapPin,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  Zap,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import type { ResumeVersionItem } from "@/components/interview/MyResumesTabView";

type LiveJob = {
  id: string;
  source: string;
  title: string;
  company: string;
  location: string;
  salary?: string;
  job_type?: string;
  tags: string[];
  url: string;
  published_at?: string;
  snippet: string;
  match_score: number;
  matched_skills: string[];
  missing_skills: string[];
};

export function JobMatchTabView({
  versions,
  selectedId,
  onSelectId,
  onUploadFile,
}: {
  versions: ResumeVersionItem[];
  selectedId: number;
  onSelectId: (id: number) => void;
  onUploadFile: (file?: File) => void;
  onRefresh?: (id?: number) => Promise<void>;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const [query, setQuery] = useState("");
  const [activeQuery, setActiveQuery] = useState("");
  const [skillsUsed, setSkillsUsed] = useState<string[]>([]);
  const [jobs, setJobs] = useState<LiveJob[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const current = versions.find((v) => v.id === selectedId);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onEsc);
    };
  }, []);

  const loadJobs = async (searchOverride?: string) => {
    setLoading(true);
    setError("");
    setWarnings([]);
    const q = (searchOverride ?? query).trim();
    try {
      const endpoint = selectedId
        ? `/api/v1/resumes/${selectedId}/live-jobs${q ? `?query=${encodeURIComponent(q)}` : ""}`
        : `/api/v1/jobs/live?query=${encodeURIComponent(q || "developer")}`;
      const res = await apiFetch<{
        query: string;
        skills_used: string[];
        jobs: LiveJob[];
        warnings: string[];
      }>(endpoint);
      setJobs(res.jobs || []);
      setSkillsUsed(res.skills_used || []);
      setActiveQuery(res.query || q);
      setWarnings(res.warnings || []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not load real job listings right now.",
      );
      setJobs([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadJobs("");
  }, [selectedId]);

  return (
    <div className="space-y-5">
      {/* Top CV Selector + Real Job Search Bar */}
      <section className="relative z-20 space-y-3 rounded-2xl border border-violet-500/25 bg-[#10142f]/90 p-4 shadow-lg">
        <div className="flex flex-wrap items-center gap-3">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-violet-500/20 text-violet-300">
            <FileText className="h-4 w-4" />
          </div>

          <div ref={menuRef} className="relative min-w-[210px] flex-1">
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
              className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-left text-xs font-medium text-white transition hover:bg-white/5 sm:text-sm"
            >
              <span className="truncate">
                {current
                  ? `#${current.id} · ${current.name}`
                  : "Select your CV to match real jobs"}
              </span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                  menuOpen ? "rotate-180 text-violet-300" : ""
                }`}
              />
            </button>

            {menuOpen && (
              <div
                role="listbox"
                aria-label="Select resume"
                className="absolute left-0 right-0 top-[calc(100%+10px)] z-50 max-h-64 overflow-auto rounded-xl border border-violet-500/30 bg-[#0e122c]/95 p-1.5 shadow-[0_18px_48px_rgba(0,0,0,0.65)] backdrop-blur-xl"
              >
                {versions.length === 0 ? (
                  <div className="px-3 py-2 text-xs text-slate-400">
                    No resumes uploaded yet.
                  </div>
                ) : (
                  versions.map((v) => {
                    const active = v.id === selectedId;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => {
                          onSelectId(v.id);
                          setMenuOpen(false);
                        }}
                        className={`mt-0.5 flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition ${
                          active
                            ? "bg-violet-600/30 font-semibold text-white ring-1 ring-violet-400/30"
                            : "text-slate-200 hover:bg-white/10 hover:text-white"
                        }`}
                      >
                        <span className="truncate">
                          #{v.id} · {v.name}
                        </span>
                        {active && (
                          <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/my-resumes/create"
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
            >
              <Sparkles className="h-3.5 w-3.5" /> Create with AI
            </Link>
            <Link
              href={
                selectedId
                  ? `/ai-interview/setup?resumeId=${selectedId}`
                  : "/ai-interview/setup"
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-4 py-2 text-xs font-semibold text-white shadow-[0_0_20px_rgba(124,58,237,0.45)] transition hover:brightness-110"
            >
              <Play className="h-3 w-3 fill-white" /> Use for Interview
            </Link>
          </div>
        </div>

        {/* Search & Filter Real Jobs */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadJobs();
          }}
          className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3"
        >
          <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-xl border border-white/10 bg-[#0b0f26] px-3 py-2 focus-within:border-violet-400">
            <Search className="h-4 w-4 shrink-0 text-violet-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                activeQuery
                  ? `Showing matches for "${activeQuery}" — search another role...`
                  : "Filter real jobs by role or skill (e.g. React, Python, Full Stack)..."
              }
              className="w-full bg-transparent text-xs text-white placeholder:text-slate-500 outline-none sm:text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Find Matches
          </button>
        </form>

        {/* Extracted CV Skills used for local matching */}
        {skillsUsed.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
            <span className="mr-1 font-medium text-slate-400">
              Matching locally with CV skills:
            </span>
            {skillsUsed.slice(0, 12).map((s) => (
              <span
                key={s}
                className="rounded-full border border-violet-400/25 bg-violet-500/10 px-2.5 py-0.5 text-violet-200"
              >
                {s}
              </span>
            ))}
          </div>
        )}
      </section>

      {!selectedId && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-violet-400/40 bg-[#10142f]/70 p-4 text-xs text-slate-300">
          <div className="flex items-center gap-2.5">
            <UploadCloud className="h-5 w-5 text-violet-400" />
            <span>
              Upload your CV to calculate personalized <strong>% Match</strong> scores locally — showing live public jobs in the meantime.
            </span>
          </div>
          <label className="cursor-pointer rounded-xl bg-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-violet-500">
            Upload CV
            <input
              type="file"
              accept=".pdf,.docx"
              className="hidden"
              onChange={(e) => {
                onUploadFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
        </div>
      )}

      {(error || warnings.length > 0) && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="space-y-0.5">
            {error && <p>{error}</p>}
            {warnings.map((w, i) => (
              <p key={i}>{w}</p>
            ))}
          </div>
        </div>
      )}

      {/* Real Matching Jobs Grid */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <Briefcase className="h-4 w-4 text-violet-400" />
            Real Matching Jobs
            <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-semibold text-violet-200">
              {jobs.length}
            </span>
          </h2>
          <span className="text-[11px] text-slate-400">
            Live feeds: Remotive &amp; Arbeitnow • Resume stays private on your device
          </span>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-violet-500/20 bg-[#10142f]/80 p-12 text-sm text-slate-300">
            <Loader2 className="h-5 w-5 animate-spin text-violet-400" />
            Fetching real live jobs and matching against your CV...
          </div>
        ) : jobs.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-[#10142f]/80 p-10 text-center text-sm text-slate-400 space-y-3">
            <p>No live jobs found for this search right now.</p>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                void loadJobs("developer");
              }}
              className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
            >
              Show General Developer Jobs
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {jobs.map((job) => {
              const badgeTone =
                job.match_score >= 70
                  ? "bg-emerald-500/15 text-emerald-300 ring-emerald-400/35"
                  : job.match_score >= 40
                    ? "bg-violet-500/20 text-violet-200 ring-violet-400/35"
                    : "bg-white/10 text-slate-300 ring-white/15";

              return (
                <article
                  key={job.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-5 shadow-lg transition hover:border-violet-400/45"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <h3 className="text-sm font-bold text-white leading-snug">
                          {job.title}
                        </h3>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                          <span className="inline-flex items-center gap-1 text-slate-200">
                            <Building2 className="h-3.5 w-3.5 text-violet-400" />
                            {job.company}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-sky-400" />
                            {job.location}
                          </span>
                          <span className="rounded-md bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-violet-200">
                            {job.source}
                          </span>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-3 py-1 text-xs font-extrabold ring-1 ${badgeTone}`}
                      >
                        {job.match_score}% Match
                      </span>
                    </div>

                    {(job.salary || job.job_type || job.published_at) && (
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
                        {job.salary && (
                          <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-emerald-300">
                            {job.salary}
                          </span>
                        )}
                        {job.job_type && (
                          <span className="rounded-full bg-white/5 px-2.5 py-0.5">
                            {job.job_type}
                          </span>
                        )}
                        {job.published_at && (
                          <span className="text-slate-500">{job.published_at}</span>
                        )}
                      </div>
                    )}

                    <p className="line-clamp-2 text-xs leading-relaxed text-slate-300">
                      {job.snippet}
                    </p>

                    {(job.matched_skills.length > 0 || job.missing_skills.length > 0) && (
                      <div className="flex flex-wrap gap-1.5">
                        {job.matched_skills.slice(0, 5).map((s) => (
                          <span
                            key={`m-${s}`}
                            className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-medium text-emerald-300"
                          >
                            ✓ {s}
                          </span>
                        ))}
                        {job.missing_skills.slice(0, 3).map((s) => (
                          <span
                            key={`x-${s}`}
                            className="rounded-full bg-rose-500/10 px-2.5 py-0.5 text-[10px] font-medium text-rose-300"
                          >
                            + {s}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
                    <a
                      href={job.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-3.5 py-2 text-xs font-semibold text-white shadow-[0_0_16px_rgba(124,58,237,0.35)] hover:brightness-110"
                    >
                      Apply Now <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    <Link
                      href={
                        selectedId
                          ? `/ai-interview/setup?resumeId=${selectedId}`
                          : "/ai-interview/setup"
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
                    >
                      <Play className="h-3 w-3 fill-current" /> Practice Interview
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Bottom 4-Feature Trust Strip */}
      <section className="grid grid-cols-2 gap-3 rounded-2xl border border-violet-500/20 bg-[#10142f]/80 p-4 md:grid-cols-4">
        {[
          { icon: Zap, title: "Live Feeds", sub: "Real public jobs", color: "text-amber-400" },
          { icon: ShieldCheck, title: "Private Matching", sub: "CV stays local", color: "text-sky-400" },
          { icon: BarChart3, title: "Smart Scoring", sub: "Ranked by fit", color: "text-violet-400" },
          { icon: CheckCircle2, title: "Ready to Apply", sub: "Direct job links", color: "text-emerald-400" },
        ].map((f) => (
          <div key={f.title} className="flex items-center gap-3 px-2 py-1">
            <f.icon className={`h-6 w-6 shrink-0 ${f.color}`} />
            <div className="min-w-0">
              <div className="truncate text-xs font-bold text-white">{f.title}</div>
              <div className="truncate text-[11px] text-slate-400">{f.sub}</div>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
