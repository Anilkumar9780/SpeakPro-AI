"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Clock,
  Cloud,
  Code2,
  FileText,
  Lightbulb,
  Loader2,
  Mic,
  Monitor,
  Play,
  Server,
  Sparkles,
  Star,
  Upload,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

interface QuestionItem {
  category: string;
  question: string;
}

interface HistoryRow {
  id: number;
  target_role: string;
  interview_type: string;
  difficulty: string;
  overall_score: number | null;
  status: string;
  created_at: string | null;
  progress?: { total_core_questions?: number };
}

const ROLE_CHIPS = [
  { label: "Full Stack Developer", Icon: Code2 },
  { label: "Frontend Dev", Icon: Monitor },
  { label: "Backend Dev", Icon: Server },
  { label: "DevOps", Icon: Cloud },
];

export default function InterviewPrepPage() {
  const [roleTitle, setRoleTitle] = useState("Full Stack Developer");
  const [resumeText, setResumeText] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [skills, setSkills] = useState<string[]>([]);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPaste, setShowPaste] = useState(false);

  useEffect(() => {
    apiFetch<{ role_title: string; skills: string[]; questions: QuestionItem[] } | null>(
      "/api/interview/latest",
    )
      .then((data) => {
        if (data) {
          setRoleTitle(data.role_title || "Full Stack Developer");
          setSkills(data.skills || []);
          setQuestions(data.questions || []);
        }
      })
      .catch(() => {});

    apiFetch<{ interviews: HistoryRow[] }>("/api/v1/interviews/history")
      .then((d) => setHistory((d.interviews || []).slice(0, 5)))
      .catch(() => {});
  }, []);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const form = new FormData();
      form.append("role_title", roleTitle);
      form.append("resume_text", resumeText);
      form.append("job_description", jobDescription);
      if (resumeFile) form.append("resume_file", resumeFile);

      const res = await apiFetch<{ skills: string[]; questions: QuestionItem[] }>(
        "/api/interview/prepare",
        {
          method: "POST",
          body: form,
        },
      );
      setSkills(res.skills || []);
      setQuestions(res.questions || []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not generate interview questions. Try again.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="mx-auto max-w-7xl space-y-3 p-0 md:p-0">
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

        <div className="relative z-10 max-w-2xl space-y-3">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/30 bg-violet-500/15 px-3 py-1 text-xs font-medium text-violet-200">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
            AI-Powered Interview Preparation
          </span>

          <h1 className="text-3xl font-extrabold tracking-tight text-white md:text-[2.5rem] leading-tight">
            Interview{" "}
            <span className="bg-gradient-to-r from-violet-400 via-indigo-400 to-sky-400 bg-clip-text text-transparent">
              Preparation
            </span>
          </h1>

          <p className="text-xs text-slate-300 sm:text-sm">
            Upload your resume and job description to get personalized interview questions, practice with AI and boost your confidence.
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-200">
            {[
              "Resume Analysis",
              "Tailored Questions",
              "Mock Interviews",
              "Performance Report",
            ].map((item) => (
              <span key={item} className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-violet-400" />
                {item}
              </span>
            ))}
          </div>
        </div>
      </header>

      {/* Main 2-Column Upload & What You'll Get */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Upload & Generate Form */}
        <form
          onSubmit={handleGenerate}
          className="space-y-5 rounded-2xl border border-violet-500/25 bg-[#10142f]/90 p-5 md:p-6 shadow-xl lg:col-span-8"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-violet-600 to-indigo-500 text-white shadow-[0_0_20px_rgba(124,58,237,0.45)]">
                <Upload className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white md:text-lg">
                  Upload Your Resume &amp; Job Description
                </h2>
                <p className="text-xs text-slate-400">
                  Let AI analyze your profile locally and generate personalized interview questions.
                </p>
              </div>
            </div>
            <Link
              href="/voice"
              className="hidden sm:inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-violet-400/35 bg-violet-500/15 px-3 py-1.5 text-xs font-semibold text-violet-200 hover:bg-violet-500/25"
            >
              <Mic className="h-3.5 w-3.5" /> Mock Voice
            </Link>
          </div>

          {/* Side-by-side Upload Boxes */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Upload Resume */}
            <label className="flex cursor-pointer flex-col items-center justify-center gap-2.5 rounded-2xl border border-dashed border-violet-400/45 bg-[#0b0f26]/80 p-5 text-center transition hover:border-violet-400 hover:bg-[#151a3c]/60">
              <FileText className="h-8 w-8 text-sky-400" />
              <div>
                <div className="text-sm font-semibold text-white">
                  Upload Resume
                </div>
                <div className="text-[11px] text-slate-400">
                  PDF or TXT (100% local)
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-1.5 text-xs font-semibold text-white shadow-[0_0_16px_rgba(124,58,237,0.4)]">
                <Upload className="h-3.5 w-3.5" /> Choose File
              </span>
              {resumeFile ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-300 truncate max-w-full">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  {resumeFile.name}
                </span>
              ) : (
                <span className="text-[11px] text-slate-500">
                  Optional if you paste highlights
                </span>
              )}
              <input
                type="file"
                accept=".pdf,.txt,.md"
                className="hidden"
                onChange={(e) => setResumeFile(e.target.files?.[0] || null)}
              />
            </label>

            {/* Job Description box */}
            <div className="flex flex-col justify-between gap-2 rounded-2xl border border-dashed border-violet-400/35 bg-[#0b0f26]/80 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Briefcase className="h-4 w-4 text-sky-400" />
                Job Description (Optional)
              </div>
              <textarea
                rows={4}
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                placeholder="Paste the job description for tailored HR & technical questions..."
                className="w-full flex-1 resize-none rounded-xl border border-white/10 bg-[#121738] p-2.5 text-xs text-white placeholder:text-slate-500 outline-none focus:border-violet-400"
              />
            </div>
          </div>

          {/* Focus Role Selector */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-200">
                Select Interview Focus
              </span>
              <button
                type="button"
                onClick={() => setShowPaste((v) => !v)}
                className="text-[11px] font-medium text-violet-300 hover:underline"
              >
                {showPaste ? "Hide resume text box" : "+ Paste resume highlights"}
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {ROLE_CHIPS.map(({ label, Icon }) => {
                const active = roleTitle === label;
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setRoleTitle(label)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      active
                        ? "border-violet-400 bg-gradient-to-r from-violet-600 to-indigo-500 text-white shadow-[0_0_16px_rgba(124,58,237,0.45)]"
                        : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" /> {label}
                  </button>
                );
              })}
              <input
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                placeholder="Custom role..."
                className="min-w-[140px] flex-1 rounded-xl border border-white/10 bg-[#0b0f26] px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:border-violet-400"
              />
            </div>
          </div>

          {showPaste && (
            <textarea
              rows={3}
              value={resumeText}
              onChange={(e) => setResumeText(e.target.value)}
              placeholder="Paste key projects, React/Next.js/Node.js/Python experience..."
              className="w-full rounded-xl border border-white/10 bg-[#0b0f26] px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:border-violet-400"
            />
          )}

          {error && (
            <p className="text-xs text-rose-400">{error}</p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 via-indigo-500 to-sky-500 px-6 py-3 text-sm font-semibold text-white shadow-[0_0_26px_rgba(124,58,237,0.45)] transition hover:brightness-110 disabled:opacity-50"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Extracting &amp; Generating...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" /> Generate My Interview Questions{" "}
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>

        {/* Right: What You'll Get */}
        <aside className="flex flex-col justify-between rounded-2xl border border-violet-500/25 bg-[#10142f]/90 p-5 shadow-xl lg:col-span-4 space-y-5">
          <div className="space-y-4">
            <h3 className="flex items-center gap-2 text-sm font-bold text-white md:text-base">
              <Lightbulb className="h-4 w-4 text-amber-400" />
              What You&apos;ll Get?
            </h3>
            <ul className="space-y-3 text-xs text-slate-200">
              {[
                "Personalized Interview Questions (based on your resume & JD)",
                "HR & Technical Questions",
                "Mock Voice Interview",
                "Detailed Feedback & Score",
                "Tips to Improve",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <Link
            href="/ai-interview/setup"
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-violet-400/35 bg-violet-600/20 px-4 py-2.5 text-xs font-semibold text-violet-100 transition hover:bg-violet-600/35"
          >
            <Play className="h-3.5 w-3.5 fill-current" /> Launch Full AI Interview
          </Link>
        </aside>
      </div>

      {/* Generated Skills & Tailored Questions */}
      {(skills.length > 0 || questions.length > 0) && (
        <section className="rounded-2xl border border-violet-500/25 bg-[#10142f]/90 p-5 shadow-xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-bold text-white md:text-base">
              <Briefcase className="h-4 w-4 text-violet-400" />
              Extracted Skills &amp; Tailored Questions
            </h2>
            <span className="rounded-full bg-violet-500/15 px-3 py-0.5 text-[11px] font-semibold text-violet-200">
              {questions.length} Questions
            </span>
          </div>

          {skills.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {skills.map((s) => (
                <span
                  key={s}
                  className="rounded-full border border-violet-400/25 bg-violet-500/10 px-2.5 py-0.5 text-[11px] font-medium text-violet-200"
                >
                  {s}
                </span>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {questions.map((q, idx) => (
              <article
                key={idx}
                className="space-y-1.5 rounded-xl border border-white/10 bg-[#0b0f26]/80 p-4"
              >
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  {q.category}
                </span>
                <p className="text-xs leading-relaxed text-slate-200">
                  {q.question}
                </p>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Your Interview Preparation History */}
      <section className="rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-5 shadow-lg space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold text-white md:text-base">
              <Clock className="h-4 w-4 text-violet-400" />
              Your Interview Preparation History
            </h2>
            <p className="text-xs text-slate-400">
              Track your practice sessions and performance over time.
            </p>
          </div>
          <Link
            href="/ai-interview/history"
            className="inline-flex items-center gap-1 text-xs font-medium text-violet-300 hover:text-white"
          >
            View All <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {history.length === 0 ? (
          <p className="rounded-xl border border-white/10 bg-white/[0.03] p-5 text-center text-xs text-slate-400">
            No interview sessions yet. Generate questions above or start a full AI interview.
          </p>
        ) : (
          <div className="overflow-auto">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead className="border-b border-white/10 text-slate-400">
                <tr>
                  <th className="py-2 pr-4">Date</th>
                  <th className="py-2 pr-4">Role</th>
                  <th className="py-2 pr-4">Focus</th>
                  <th className="py-2 pr-4">Questions</th>
                  <th className="py-2 pr-4">Score</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-slate-200">
                {history.map((row) => (
                  <tr key={row.id}>
                    <td className="py-3 pr-4 whitespace-nowrap text-slate-400">
                      {row.created_at ? row.created_at.slice(0, 10) : "—"}
                    </td>
                    <td className="py-3 pr-4 font-semibold text-white">
                      {row.target_role}
                    </td>
                    <td className="py-3 pr-4">{row.interview_type}</td>
                    <td className="py-3 pr-4">
                      {row.progress?.total_core_questions ?? "—"}
                    </td>
                    <td className="py-3 pr-4 font-bold text-emerald-300">
                      {row.overall_score == null ? "—" : `${Math.round(row.overall_score)}%`}
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        {row.status === "completed" ? (
                          <Link
                            href={`/ai-interview/result/${row.id}`}
                            className="rounded-lg bg-violet-600/25 px-3 py-1.5 font-semibold text-violet-200 hover:bg-violet-600/40"
                          >
                            View Report
                          </Link>
                        ) : (
                          <Link
                            href={`/ai-interview/device-check?id=${row.id}`}
                            className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 font-semibold text-slate-200 hover:bg-white/10"
                          >
                            Resume
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
