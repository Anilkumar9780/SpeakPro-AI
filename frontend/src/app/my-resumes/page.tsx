"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Copy,
  Download,
  FileText,
  Mic,
  Pencil,
  Sparkles,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { API_BASE, apiFetch, backendFetch } from "@/lib/api";

type ResumeCard = {
  id: number;
  name: string;
  parent?: number | null;
  role?: string | null;
  score?: number | null;
  match_score?: number | null;
  confirmed?: boolean;
  step?: number;
};

export default function MyResumesPage() {
  const [resumes, setResumes] = useState<ResumeCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);

  const load = async () => {
    try {
      const list = await apiFetch<ResumeCard[]>("/api/v1/resumes");
      setResumes(list || []);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const uploadFile = async (file?: File) => {
    if (!file) return;
    if (!/\.(pdf|docx)$/i.test(file.name) || file.size === 0 || file.size > 10485760) {
      setError("Choose a non-empty PDF or DOCX file up to 10 MB.");
      return;
    }
    setUploading(true);
    setError("");
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await backendFetch(`${API_BASE}/api/v1/resumes/upload`, {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok || !data?.id) throw new Error(data?.detail || "Upload failed");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const rename = async (item: ResumeCard) => {
    const next = prompt("Rename resume:", item.name);
    if (!next || !next.trim() || next.trim() === item.name) return;
    try {
      await apiFetch(`/api/v1/resumes/${item.id}/meta`, {
        method: "PATCH",
        body: JSON.stringify({ name: next.trim() }),
      });
      await load();
    } catch (e) {
      setError(String(e));
    }
  };

  const duplicate = async (id: number) => {
    try {
      await apiFetch(`/api/v1/resumes/${id}/duplicate`, { method: "POST" });
      await load();
    } catch (e) {
      setError(String(e));
    }
  };

  const remove = async (id: number) => {
    if (!confirm("Permanently delete this resume? Interview history remains safe.")) return;
    try {
      await apiFetch(`/api/v1/resumes/${id}`, { method: "DELETE" });
      await load();
    } catch (e) {
      setError(String(e));
    }
  };

  const downloadOriginal = async (item: ResumeCard) => {
    const res = await backendFetch(`${API_BASE}/api/v1/resumes/${item.id}/export?format=original`, {
      method: "POST",
    });
    if (!res.ok) return setError("Could not download file.");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(await res.blob());
    a.download = item.name;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <main className=" p-0 md:p-90 space-y-3">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/ai-interview" className="text-xs text-violet-400 hover:underline">
            ← Back to Interview Studio
          </Link>
          <h1 className="text-3xl font-bold tracking-tight mt-1">My Resumes</h1>
          <p className="text-sm text-muted-foreground">
            Manage resumes, run ATS optimization, export clean PDFs, or start an AI interview immediately.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/my-resumes/create"
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-4 py-2.5 text-sm font-semibold text-emerald-300"
          >
            <Sparkles className="h-4 w-4" /> Create CV with AI
          </Link>
          <label className="inline-flex items-center gap-2 rounded-xl bg-violet-600 hover:bg-violet-500 px-4 py-2.5 text-sm font-semibold text-white cursor-pointer">
            <UploadCloud className="h-4 w-4" />
            {uploading ? "Uploading..." : "Upload Resume"}
            <input
              type="file"
              accept=".pdf,.docx"
              className="hidden"
              onChange={(e) => {
                void uploadFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
        </div>
      </header>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-400">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">
          Loading your resumes...
        </div>
      ) : resumes.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-border bg-card p-12 text-center space-y-3">
          <FileText className="h-10 w-10 mx-auto text-violet-400" />
          <h2 className="text-lg font-semibold">No resumes uploaded yet</h2>
          <p className="text-xs text-muted-foreground">
            Upload a PDF or DOCX resume (up to 10 MB) to optimize for ATS or start a personalized AI interview.
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {resumes.map((r) => (
            <article key={r.id} className="rounded-2xl border border-border bg-card p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="p-2.5 rounded-xl bg-violet-500/10 text-violet-400 shrink-0">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-semibold text-sm truncate">{r.name}</h2>
                    <p className="text-xs text-muted-foreground">
                      #{r.id} {r.role ? `• ${r.role}` : "• Ready for interview & ATS check"}
                    </p>
                  </div>
                </div>
                {r.score != null && (
                  <span className="shrink-0 text-xs font-semibold px-2.5 py-1 rounded-full bg-violet-500/15 text-violet-300">
                    ATS {r.score}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <Link
                  href={`/my-resumes/${r.id}/optimize`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <Sparkles className="h-3.5 w-3.5" /> Optimize &amp; ATS
                </Link>
                <Link
                  href={`/ai-interview/setup?resumeId=${r.id}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-violet-500/40 bg-violet-500/10 hover:bg-violet-500/20 px-3 py-1.5 text-xs font-semibold text-violet-300"
                >
                  <Mic className="h-3.5 w-3.5" /> Use for Interview
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-border text-xs text-muted-foreground">
                <button onClick={() => void downloadOriginal(r)} className="inline-flex items-center gap-1 hover:text-foreground">
                  <Download className="h-3.5 w-3.5" /> Download
                </button>
                <button onClick={() => void rename(r)} className="inline-flex items-center gap-1 hover:text-foreground">
                  <Pencil className="h-3.5 w-3.5" /> Rename
                </button>
                <button onClick={() => void duplicate(r.id)} className="inline-flex items-center gap-1 hover:text-foreground">
                  <Copy className="h-3.5 w-3.5" /> Duplicate
                </button>
                <button onClick={() => void remove(r.id)} className="inline-flex items-center gap-1 text-rose-400 hover:text-rose-300 ml-auto">
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
