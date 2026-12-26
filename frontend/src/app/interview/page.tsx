"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Briefcase, FileText, Mic, Sparkles } from "lucide-react";
import { apiFetch } from "@/lib/api";

interface QuestionItem {
  category: string;
  question: string;
}

export default function InterviewPrepPage() {
  const [roleTitle, setRoleTitle] = useState("Senior Full Stack Developer");
  const [resumeText, setResumeText] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [skills, setSkills] = useState<string[]>([]);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    apiFetch<{ role_title: string; skills: string[]; questions: QuestionItem[] } | null>("/api/interview/latest")
      .then((data) => {
        if (data) {
          setRoleTitle(data.role_title);
          setSkills(data.skills);
          setQuestions(data.questions);
        }
      })
      .catch(() => {});
  }, []);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const form = new FormData();
      form.append("role_title", roleTitle);
      form.append("resume_text", resumeText);
      form.append("job_description", jobDescription);
      if (resumeFile) form.append("resume_file", resumeFile);

      const res = await apiFetch<{ skills: string[]; questions: QuestionItem[] }>("/api/interview/prepare", {
        method: "POST",
        body: form,
      });
      setSkills(res.skills);
      setQuestions(res.questions);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Job Interview Preparation</h1>
          <p className="text-sm text-muted-foreground">
            Upload your resume & job description locally to generate tailored HR, Technical, and STAR questions
          </p>
        </div>
        <Link
          href="/voice"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-semibold"
        >
          <Mic className="h-4 w-4" /> Start Mock Voice Interview
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleGenerate} className="rounded-xl border border-border bg-card p-5 space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-medium">Target Role</label>
            <input
              value={roleTitle}
              onChange={(e) => setRoleTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5" /> Upload Resume (PDF or TXT, processed 100% locally)
            </label>
            <input
              type="file"
              accept=".pdf,.txt,.md"
              onChange={(e) => setResumeFile(e.target.files?.[0] || null)}
              className="w-full text-xs text-muted-foreground"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium">Or Paste Resume Highlights</label>
            <textarea
              rows={3}
              value={resumeText}
              onChange={(e) => setResumeText(e.target.value)}
              placeholder="Paste key projects, React/Next.js/Node.js/Python experience..."
              className="w-full px-3 py-2 rounded-lg bg-background border border-border text-xs"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium">Job Description</label>
            <textarea
              rows={4}
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              placeholder="Paste the international job description..."
              className="w-full px-3 py-2 rounded-lg bg-background border border-border text-xs"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-lg bg-indigo-500 hover:bg-indigo-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            <Sparkles className="h-4 w-4" /> {loading ? "Extracting & Generating..." : "Generate Personalized Questions"}
          </button>
        </form>

        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Briefcase className="h-4 w-4 text-indigo-400" />
            <span>Extracted Skills & Tailored Questions</span>
          </div>

          {skills.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {skills.map((s) => (
                <span key={s} className="px-2.5 py-1 rounded-full bg-indigo-500/15 text-indigo-400 text-xs font-medium">
                  {s}
                </span>
              ))}
            </div>
          )}

          <div className="space-y-3">
            {questions.length === 0 ? (
              <p className="text-xs text-muted-foreground py-8 text-center border border-dashed border-border rounded-lg">
                Submit your resume or job description to generate personalized questions.
              </p>
            ) : (
              questions.map((q, idx) => (
                <div key={idx} className="p-3.5 rounded-lg bg-muted/40 border border-border space-y-1">
                  <span className="text-[11px] uppercase tracking-wider font-semibold text-amber-400">
                    {q.category}
                  </span>
                  <p className="text-sm">{q.question}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
