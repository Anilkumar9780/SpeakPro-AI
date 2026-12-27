"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, Sparkles } from "lucide-react";
import { apiFetch } from "@/lib/api";

type TemplateInfo = {
  id: string;
  name: string;
  description: string;
  default_accent: string;
};

export default function CreateResumeWithAIPage() {
  const router = useRouter();
  const [templates, setTemplates] = useState<TemplateInfo[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [fullName, setFullName] = useState("");
  const [targetRole, setTargetRole] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [location, setLocation] = useState("");
  const [linkedin, setLinkedin] = useState("");
  const [github, setGithub] = useState("");
  const [yearsExp, setYearsExp] = useState("");
  const [skills, setSkills] = useState("");
  const [summaryNotes, setSummaryNotes] = useState("");
  const [experienceNotes, setExperienceNotes] = useState("");
  const [projects, setProjects] = useState("");
  const [education, setEducation] = useState("");
  const [template, setTemplate] = useState("modern_pro");

  useEffect(() => {
    apiFetch<{ full_name?: string; email?: string }>("/api/v1/auth/me")
      .then((u) => {
        if (u?.full_name) setFullName((p) => p || u.full_name || "");
        if (u?.email) setEmail((p) => p || u.email || "");
      })
      .catch(() => { });
    apiFetch<TemplateInfo[]>("/api/v1/resumes/templates")
      .then((list) => setTemplates(list || []))
      .catch(() => { });
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !targetRole.trim()) {
      setError("Full Name and Target Role are required.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const created = await apiFetch<{ id: number }>(
        "/api/v1/resumes/create-with-ai",
        {
          method: "POST",
          body: JSON.stringify({
            full_name: fullName.trim(),
            target_role: targetRole.trim(),
            email: email.trim(),
            phone: phone.trim(),
            location: location.trim(),
            linkedin: linkedin.trim(),
            github: github.trim(),
            years_experience: yearsExp ? Number(yearsExp) : null,
            skills: skills.trim(),
            summary_notes: summaryNotes.trim(),
            experience_notes: experienceNotes.trim(),
            projects: projects.trim(),
            education: education.trim(),
            template,
          }),
        },
      );
      router.push(`/my-resumes/${created.id}/editor`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create resume.");
      setBusy(false);
    }
  };

  return (
    <main className="space-y-3 p-0 md:p-0">
      <header className="relative overflow-hidden rounded-3xl border border-violet-500/25 bg-[#0c1029] p-6 shadow-xl">
        <Link
          href="/ai-interview?tab=1"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-300 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to My Resumes
        </Link>
        <h1 className="mt-2 flex items-center gap-2 text-2xl font-extrabold text-white md:text-3xl">
          <Sparkles className="h-6 w-6 text-violet-400" />
          Create CV from Scratch{" "}
          <span className="bg-gradient-to-r from-violet-400 to-sky-400 bg-clip-text text-transparent">
            with AI
          </span>
        </h1>
        <p className="mt-1 text-xs text-slate-300 sm:text-sm">
          Don&apos;t have a CV ready? Enter your real details and AI will draft an ATS-friendly resume straight inside the Canva-like editor.
        </p>
      </header>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
          {error}
        </div>
      )}

      <form
        onSubmit={handleCreate}
        className="space-y-5 rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-6 shadow-xl"
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <label className="space-y-1 text-xs">
            <span className="font-medium text-slate-200">Full Name *</span>
            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Anil Kumar"
              className="w-full rounded-xl border border-white/15 bg-[#0b0f26] px-3 py-2.5 text-sm text-white outline-none focus:border-violet-400"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-medium text-slate-200">Target Job Role *</span>
            <input
              required
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              placeholder="e.g. Full Stack Developer"
              className="w-full rounded-xl border border-white/15 bg-[#0b0f26] px-3 py-2.5 text-sm text-white outline-none focus:border-violet-400"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-medium text-slate-200">Email</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[#0b0f26] px-3 py-2.5 text-sm text-white outline-none focus:border-violet-400"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-medium text-slate-200">Phone</span>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 ..."
              className="w-full rounded-xl border border-white/15 bg-[#0b0f26] px-3 py-2.5 text-sm text-white outline-none focus:border-violet-400"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-medium text-slate-200">Location</span>
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="City, Country"
              className="w-full rounded-xl border border-white/15 bg-[#0b0f26] px-3 py-2.5 text-sm text-white outline-none focus:border-violet-400"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-medium text-slate-200">Years of Experience</span>
            <input
              type="number"
              min={0}
              max={50}
              step={0.5}
              value={yearsExp}
              onChange={(e) => setYearsExp(e.target.value)}
              placeholder="e.g. 2"
              className="w-full rounded-xl border border-white/15 bg-[#0b0f26] px-3 py-2.5 text-sm text-white outline-none focus:border-violet-400"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-medium text-slate-200">LinkedIn (Optional)</span>
            <input
              value={linkedin}
              onChange={(e) => setLinkedin(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[#0b0f26] px-3 py-2.5 text-sm text-white outline-none focus:border-violet-400"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-medium text-slate-200">GitHub / Portfolio (Optional)</span>
            <input
              value={github}
              onChange={(e) => setGithub(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[#0b0f26] px-3 py-2.5 text-sm text-white outline-none focus:border-violet-400"
            />
          </label>
        </div>

        <label className="block space-y-1 text-xs">
          <span className="font-medium text-slate-200">Skills (comma separated)</span>
          <input
            value={skills}
            onChange={(e) => setSkills(e.target.value)}
            placeholder="React.js, Next.js, TypeScript, Node.js, Python, SQL"
            className="w-full rounded-xl border border-white/15 bg-[#0b0f26] px-3 py-2.5 text-sm text-white outline-none focus:border-violet-400"
          />
        </label>

        <label className="block space-y-1 text-xs">
          <span className="font-medium text-slate-200">Short Summary Notes (Optional)</span>
          <textarea
            rows={2}
            value={summaryNotes}
            onChange={(e) => setSummaryNotes(e.target.value)}
            placeholder="Briefly describe your background and career goal..."
            className="w-full rounded-xl border border-white/15 bg-[#0b0f26] px-3 py-2.5 text-sm text-white outline-none focus:border-violet-400"
          />
        </label>

        <label className="block space-y-1 text-xs">
          <span className="font-medium text-slate-200">Experience / Internships (Your real roles &amp; work)</span>
          <textarea
            rows={4}
            value={experienceNotes}
            onChange={(e) => setExperienceNotes(e.target.value)}
            placeholder="Company, role, dates, and what you built..."
            className="w-full rounded-xl border border-white/15 bg-[#0b0f26] px-3 py-2.5 text-sm text-white outline-none focus:border-violet-400"
          />
        </label>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <label className="space-y-1 text-xs">
            <span className="font-medium text-slate-200">Projects (Optional)</span>
            <textarea
              rows={3}
              value={projects}
              onChange={(e) => setProjects(e.target.value)}
              placeholder="Project name, tech used, what it does..."
              className="w-full rounded-xl border border-white/15 bg-[#0b0f26] px-3 py-2.5 text-sm text-white outline-none focus:border-violet-400"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-medium text-slate-200">Education</span>
            <textarea
              rows={3}
              value={education}
              onChange={(e) => setEducation(e.target.value)}
              placeholder="Degree, University, Graduation Year"
              className="w-full rounded-xl border border-white/15 bg-[#0b0f26] px-3 py-2.5 text-sm text-white outline-none focus:border-violet-400"
            />
          </label>
        </div>

        {/* Template selector */}
        <div className="space-y-2">
          <span className="text-xs font-medium text-slate-200">Starting Template</span>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-6">
            {templates.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTemplate(t.id)}
                className={`rounded-xl border px-2.5 py-2 text-xs font-semibold transition ${template === t.id
                    ? "border-violet-400 bg-violet-600/30 text-white shadow-[0_0_16px_rgba(124,58,237,0.35)]"
                    : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
                  }`}
              >
                {t.name}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <p className="text-[11px] text-slate-400">
            AI will never invent fake jobs, degrees, or numbers — only format your real facts.
          </p>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-6 py-3 text-sm font-semibold text-white shadow-[0_0_24px_rgba(124,58,237,0.5)] transition hover:brightness-110 disabled:opacity-50"
          >
            {busy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Generating CV...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" /> Generate CV with AI &amp; Open Editor
              </>
            )}
          </button>
        </div>
      </form>
    </main>
  );
}
