"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Download,
  Loader2,
  Mic,
  Save,
  Sparkles,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { API_BASE, apiFetch, backendFetch } from "@/lib/api";

type TemplateInfo = {
  id: string;
  name: string;
  description: string;
  default_font: string;
  default_accent: string;
};

type IssueItem = {
  severity: string;
  section: string;
  problem: string;
  original: string;
  explanation: string;
  fix: string;
};

type QualityItem = {
  section: string;
  observation: string;
  original: string;
  question: string;
};

type SuggestionItem = {
  original: string;
  suggested: string;
  reason: string;
};

type ResumeData = {
  id: number;
  name: string;
  text?: string;
  draft_text?: string;
  selected_template?: string;
  suggestion_decisions?: Record<string, string>;
  step?: number;
  role?: string | null;
  profile?: { full_name?: string; technical_skills?: string[] };
  ats?: {
    score: number | null;
    confidence?: string;
    breakdown?: { label: string; points: number; weight: number }[];
    passed?: string[];
    warnings?: string[];
    critical?: string[];
    recommendations?: string[];
    issues?: IssueItem[];
  };
  match?: {
    score: number | null;
    matched?: string[];
    missing?: string[];
    partial?: string[];
  };
  quality?: QualityItem[];
  suggestions?: SuggestionItem[];
  explanation?: string;
  feedback?: string[];
};

const HEADING_RE =
  /^(?:summary|profile|professional summary|objective|about me|skills|technical skills|core competencies|technologies|soft skills|interpersonal skills|experience|professional experience|work experience|employment history|employment|work history|internships|projects|personal projects|key projects|education|qualifications|academic background|certifications|certificates|achievements|awards|languages):?$/i;

export default function ResumeOptimizeWorkspacePage() {
  const { resumeId } = useParams<{ resumeId: string }>();
  const url = `/api/v1/resumes/${resumeId}`;

  const [doc, setDoc] = useState<ResumeData | null>(null);
  const [templates, setTemplates] = useState<TemplateInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [stageLabel, setStageLabel] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Preview & styling controls
  const [viewMode, setViewMode] = useState<"optimized" | "original">("optimized");
  const [zoom, setZoom] = useState(100);
  const [templateId, setTemplateId] = useState("clean_ats");
  const [fontFamily, setFontFamily] = useState("Helvetica");
  const [fontSize, setFontSize] = useState(10);
  const [lineSpacing, setLineSpacing] = useState(1.3);
  const [marginPt, setMarginPt] = useState(48);
  const [accentColor, setAccentColor] = useState("#6d28d9");

  // Draft editing & undo stack
  const [draftHistory, setDraftHistory] = useState<string[]>([]);
  const [draftText, setDraftText] = useState("");
  const [decisions, setDecisions] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<"all" | "critical" | "warnings" | "quality" | "suggestions">("all");
  const [showExtracted, setShowExtracted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);

  const loadAll = async () => {
    setError("");
    try {
      const [tpls, data] = await Promise.all([
        apiFetch<TemplateInfo[]>("/api/v1/resumes/templates"),
        apiFetch<ResumeData>(url),
      ]);
      setTemplates(tpls || []);
      let loaded = data;
      if (!loaded.text) {
        await apiFetch(`${url}/extract`, { method: "POST" });
        loaded = await apiFetch<ResumeData>(url);
      }
      setDoc(loaded);
      setDraftText(loaded.draft_text || loaded.text || "");
      setDecisions(loaded.suggestion_decisions || {});
      if (loaded.selected_template) {
        setTemplateId(loaded.selected_template);
        const matchTpl = tpls.find((t) => t.id === loaded.selected_template);
        if (matchTpl) {
          setFontFamily(matchTpl.default_font);
          setAccentColor(matchTpl.default_accent);
        }
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [resumeId]);

  const runAnalysis = async () => {
    if (analyzing) return;
    setAnalyzing(true);
    setError("");
    setStageLabel("Starting ATS analysis...");
    try {
      const r = await backendFetch(`${API_BASE}${url}/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: doc?.role || "" }),
      });
      if (!r.ok || !r.body) throw new Error(`Analysis failed (${r.status})`);
      const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
      let buf = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += value;
        const blocks = buf.split("\n\n");
        buf = blocks.pop() ?? "";
        for (const b of blocks) {
          if (!b.startsWith("data: ")) continue;
          const msg = JSON.parse(b.slice(6));
          if (msg.error) throw new Error(msg.error);
          if (msg.stage) setStageLabel(msg.stage);
        }
      }
      const updated = await apiFetch<ResumeData>(url);
      setDoc(updated);
      setNotice("ATS analysis complete.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Analysis failed");
    } finally {
      setAnalyzing(false);
      setStageLabel("");
    }
  };

  const acceptSuggestion = (s: SuggestionItem, idx: number) => {
    if (!draftText.includes(s.original)) return;
    setDraftHistory((prev) => [...prev.slice(-30), draftText]);
    setDraftText((prev) => prev.replace(s.original, () => s.suggested));
    setDecisions((prev) => ({ ...prev, [String(idx)]: "accepted" }));
  };

  const rejectSuggestion = (idx: number) => {
    setDecisions((prev) => ({ ...prev, [String(idx)]: "rejected" }));
  };

  const undo = () => {
    if (!draftHistory.length) return;
    setDraftText(draftHistory[draftHistory.length - 1]);
    setDraftHistory((prev) => prev.slice(0, -1));
  };

  const saveDraft = async () => {
    setSaving(true);
    setNotice("");
    setError("");
    try {
      await apiFetch(`${url}/draft`, {
        method: "PATCH",
        body: JSON.stringify({
          draft_text: draftText,
          selected_template: templateId,
          suggestion_decisions: decisions,
        }),
      });
      setNotice("Draft saved without modifying your original uploaded file.");
    } catch (e) {
      setError(String(e));
    } finally {
      setSaving(false);
    }
  };

  const saveAsVersion = async () => {
    setSaving(true);
    setError("");
    try {
      const created = await apiFetch<{ id: number; name: string }>(`${url}/versions`, {
        method: "POST",
        body: JSON.stringify({ text: draftText }),
      });
      setNotice(`Saved new version: ${created.name} (#${created.id})`);
    } catch (e) {
      setError(String(e));
    } finally {
      setSaving(false);
    }
  };

  const exportPdf = async () => {
    setExporting(true);
    setError("");
    try {
      const safeName = (doc?.profile?.full_name || "Candidate").replace(/\s+/g, "_");
      const safeRole = (doc?.role || "Resume").replace(/\s+/g, "_");
      const filename = `${safeName}_${safeRole}_Resume.pdf`;
      const res = await backendFetch(`${API_BASE}${url}/export-styled`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          template: templateId,
          text: draftText,
          font_family: fontFamily,
          font_size: fontSize,
          line_spacing: lineSpacing,
          margin_pt: marginPt,
          accent_color: accentColor,
          filename,
        }),
      });
      if (!res.ok) throw new Error(`Export failed (${res.status})`);
      const selectable = res.headers.get("X-PDF-Selectable");
      const pages = res.headers.get("X-PDF-Pages");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await res.blob());
      a.download = filename;
      a.click();
      URL.revokeObjectURL(a.href);
      setNotice(
        `Exported ${filename}${pages ? ` (${pages} page${pages === "1" ? "" : "s"})` : ""}${
          selectable === "true" ? " — selectable text verified." : "."
        }`
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "PDF export failed");
    } finally {
      setExporting(false);
    }
  };

  // Highlight mapping from ATS issues & suggestions
  const lineHighlights = useMemo(() => {
    const map = new Map<string, "critical" | "warnings" | "suggestion">();
    for (const issue of doc?.ats?.issues || []) {
      if (issue.original) {
        const sev = issue.severity === "critical" ? "critical" : "warnings";
        for (const l of issue.original.split("\n")) {
          if (l.trim()) map.set(l.trim(), sev);
        }
      }
    }
    for (const s of doc?.suggestions || []) {
      if (s.original.trim() && !map.has(s.original.trim())) {
        map.set(s.original.trim(), "suggestion");
      }
    }
    return map;
  }, [doc]);

  const previewLines = (viewMode === "original" ? doc?.text || "" : draftText).split("\n");

  if (loading) {
    return (
      <div className="p-10 text-center text-sm text-muted-foreground flex items-center justify-center gap-2">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading optimization workspace...
      </div>
    );
  }

  return (
    <main className="mx-auto max-w-[1600px] p-4 space-y-4">
      {/* Top Toolbar */}
      <header className="rounded-2xl border border-border bg-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <Link href="/my-resumes" className="text-xs text-violet-400 hover:underline inline-flex items-center gap-1">
            <ArrowLeft className="h-3.5 w-3.5" /> My Resumes
          </Link>
          <h1 className="text-lg font-bold truncate">{doc?.name || "Resume Optimizer"}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => void runAnalysis()}
            disabled={analyzing}
            className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 px-3.5 py-2 text-xs font-semibold text-white"
          >
            {analyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            {analyzing ? stageLabel || "Analyzing..." : "Run ATS Analysis"}
          </button>
          <button
            onClick={undo}
            disabled={!draftHistory.length}
            className="inline-flex items-center gap-1 rounded-xl border border-border px-3 py-2 text-xs hover:bg-muted disabled:opacity-40"
          >
            <Undo2 className="h-3.5 w-3.5" /> Undo
          </button>
          <button
            onClick={() => void saveDraft()}
            disabled={saving}
            className="inline-flex items-center gap-1 rounded-xl border border-border px-3 py-2 text-xs hover:bg-muted"
          >
            <Save className="h-3.5 w-3.5" /> Save Draft
          </button>
          <button
            onClick={() => void saveAsVersion()}
            disabled={saving}
            className="rounded-xl border border-border px-3 py-2 text-xs hover:bg-muted"
          >
            Save New Version
          </button>
          <button
            onClick={() => void exportPdf()}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-white"
          >
            <Download className="h-3.5 w-3.5" /> Export PDF
          </button>
          <Link
            href={`/ai-interview/setup?resumeId=${resumeId}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-violet-500/40 bg-violet-500/10 px-3.5 py-2 text-xs font-semibold text-violet-300"
          >
            <Mic className="h-3.5 w-3.5" /> Use for Interview
          </Link>
        </div>
      </header>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-400">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-400">
          {notice}
        </div>
      )}

      {/* Split-Screen Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT: Document Preview & Template Customization */}
        <section className="lg:col-span-7 rounded-2xl border border-border bg-card p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border">
            <div className="inline-flex rounded-xl border border-border p-0.5 text-xs">
              <button
                onClick={() => setViewMode("optimized")}
                className={`px-3 py-1 rounded-lg ${viewMode === "optimized" ? "bg-violet-600 text-white" : ""}`}
              >
                Optimized Draft
              </button>
              <button
                onClick={() => setViewMode("original")}
                className={`px-3 py-1 rounded-lg ${viewMode === "original" ? "bg-violet-600 text-white" : ""}`}
              >
                Original
              </button>
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              <button onClick={() => setZoom((z) => Math.max(75, z - 10))} className="p-1.5 rounded-lg border border-border">
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="w-10 text-center font-mono">{zoom}%</span>
              <button onClick={() => setZoom((z) => Math.min(130, z + 10))} className="p-1.5 rounded-lg border border-border">
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* 6 Template Selector */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {templates.map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  setTemplateId(t.id);
                  setFontFamily(t.default_font);
                  setAccentColor(t.default_accent);
                }}
                className={`text-left p-2.5 rounded-xl border text-xs transition-colors ${
                  templateId === t.id
                    ? "border-violet-500 bg-violet-500/15 text-violet-200"
                    : "border-border hover:bg-muted/40"
                }`}
              >
                <div className="font-semibold truncate">{t.name}</div>
                <div className="text-[10px] text-muted-foreground truncate">{t.description}</div>
              </button>
            ))}
          </div>

          {/* Typography Controls */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
            <label className="space-y-1">
              <span className="text-muted-foreground">Font</span>
              <select value={fontFamily} onChange={(e) => setFontFamily(e.target.value)} className="w-full rounded-lg border border-border bg-background px-2 py-1">
                <option value="Helvetica">Helvetica</option>
                <option value="Times-Roman">Times</option>
                <option value="Courier">Courier</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-muted-foreground">Size ({fontSize}pt)</span>
              <input type="range" min={9} max={12} step={0.5} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} className="w-full" />
            </label>
            <label className="space-y-1">
              <span className="text-muted-foreground">Spacing ({lineSpacing})</span>
              <input type="range" min={1.15} max={1.55} step={0.05} value={lineSpacing} onChange={(e) => setLineSpacing(Number(e.target.value))} className="w-full" />
            </label>
            <label className="space-y-1">
              <span className="text-muted-foreground">Margin ({marginPt}pt)</span>
              <input type="range" min={36} max={64} step={4} value={marginPt} onChange={(e) => setMarginPt(Number(e.target.value))} className="w-full" />
            </label>
            <label className="space-y-1">
              <span className="text-muted-foreground">Accent</span>
              <input type="color" value={accentColor} onChange={(e) => setAccentColor(e.target.value)} className="w-full h-7 rounded cursor-pointer bg-transparent" />
            </label>
          </div>

          {/* Color-coded highlight legend */}
          <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-rose-500" /> Critical Issue</span>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-500" /> Warning</span>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-blue-500" /> Suggestion</span>
          </div>

          {/* A4 Live Preview Sheet */}
          <div className="overflow-auto rounded-xl border border-border bg-slate-200/70 dark:bg-slate-950 p-4 max-h-[68vh]">
            <div
              className="mx-auto bg-white text-slate-900 shadow-xl rounded-sm"
              style={{
                width: `${(zoom / 100) * 650}px`,
                minHeight: "820px",
                padding: `${marginPt * 0.75}px`,
                fontFamily: fontFamily === "Times-Roman" ? "Georgia, serif" : fontFamily === "Courier" ? "monospace" : "Inter, sans-serif",
                fontSize: `${fontSize * (zoom / 100)}pt`,
                lineHeight: lineSpacing,
              }}
            >
              {previewLines.map((line, i) => {
                const trimmed = line.trim();
                const hl = lineHighlights.get(trimmed);
                const isFirst = i === 0 && trimmed.length > 0;
                const isHeading = HEADING_RE.test(trimmed);
                const bg =
                  hl === "critical"
                    ? "bg-rose-100 border-l-2 border-rose-500 pl-2"
                    : hl === "warnings"
                      ? "bg-amber-100 border-l-2 border-amber-500 pl-2"
                      : hl === "suggestion"
                        ? "bg-blue-50 border-l-2 border-blue-500 pl-2"
                        : "";
                if (!trimmed) return <div key={i} className="h-2" />;
                if (isFirst) {
                  return (
                    <div
                      key={i}
                      className={`font-bold text-xl pb-1 mb-2 ${templateId === "executive" ? "text-center" : ""} ${
                        templateId !== "clean_ats" ? "border-b-2" : ""
                      }`}
                      style={{
                        color: templateId === "clean_ats" ? "#0f172a" : accentColor,
                        borderColor: accentColor,
                      }}
                    >
                      {trimmed}
                    </div>
                  );
                }
                if (isHeading) {
                  return (
                    <div
                      key={i}
                      className={`font-bold uppercase tracking-wide mt-3 mb-1 ${templateId !== "clean_ats" ? "border-b" : ""}`}
                      style={{
                        color: templateId === "clean_ats" ? "#0f172a" : accentColor,
                        borderColor: templateId === "classic_professional" ? "#94a3b8" : accentColor,
                      }}
                    >
                      {trimmed}
                    </div>
                  );
                }
                return (
                  <p key={i} className={`whitespace-pre-wrap break-words ${bg}`}>
                    {line}
                  </p>
                );
              })}
            </div>
          </div>

          <button
            onClick={() => setShowExtracted((v) => !v)}
            className="text-xs text-violet-400 underline underline-offset-4"
          >
            {showExtracted ? "Hide" : "Edit"} raw text / ATS extracted view
          </button>
          {showExtracted && (
            <textarea
              rows={10}
              value={draftText}
              onChange={(e) => {
                setDraftHistory((prev) => [...prev.slice(-30), draftText]);
                setDraftText(e.target.value);
              }}
              className="w-full rounded-xl border border-border bg-background p-3 text-xs font-mono"
            />
          )}
        </section>

        {/* RIGHT: AI Resume Assistant */}
        <aside className="lg:col-span-5 rounded-2xl border border-border bg-card p-4 space-y-4 max-h-[85vh] overflow-auto">
          <h2 className="font-bold text-sm">AI Resume Assistant</h2>

          {/* Separated Scores */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl border border-border p-3">
              <div className="text-[10px] text-muted-foreground">ATS Compatibility</div>
              <div className="text-xl font-bold text-violet-400">{doc?.ats?.score ?? "—"}</div>
            </div>
            <div className="rounded-xl border border-border p-3">
              <div className="text-[10px] text-muted-foreground">Content Quality</div>
              <div className="text-xl font-bold text-blue-400">{doc?.quality?.length ?? 0} notes</div>
            </div>
            <div className="rounded-xl border border-border p-3">
              <div className="text-[10px] text-muted-foreground">Job Match</div>
              <div className="text-xl font-bold text-emerald-400">{doc?.match?.score ?? "—"}</div>
            </div>
          </div>

          <p className="text-[11px] text-muted-foreground">
            Estimated ATS compatibility uses deterministic parsing checks. Scores never block starting an AI interview.
          </p>

          {/* Filters */}
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            {(["all", "critical", "warnings", "quality", "suggestions"] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-2.5 py-1 rounded-full border capitalize ${
                  filter === f ? "border-violet-500 bg-violet-500/20 text-violet-300 font-semibold" : "border-border"
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          {!doc?.ats && (
            <div className="rounded-xl border border-dashed border-border p-5 text-center text-xs text-muted-foreground space-y-2">
              <p>Run ATS Analysis to inspect deterministic parsing checks and AI phrasing suggestions.</p>
              <button
                onClick={() => void runAnalysis()}
                className="rounded-lg bg-violet-600 px-3 py-1.5 text-white font-semibold"
              >
                Run ATS Analysis
              </button>
            </div>
          )}

          {/* ATS Issues */}
          {(filter === "all" || filter === "critical" || filter === "warnings") &&
            (doc?.ats?.issues || [])
              .filter((i) => filter === "all" || (filter === "critical" ? i.severity === "critical" : i.severity !== "critical"))
              .map((issue, idx) => (
                <article
                  key={`issue-${idx}`}
                  className={`rounded-xl border p-3 text-xs space-y-1 ${
                    issue.severity === "critical"
                      ? "border-rose-500/40 bg-rose-500/10"
                      : "border-amber-500/40 bg-amber-500/10"
                  }`}
                >
                  <div className="font-semibold capitalize">
                    {issue.severity} • {issue.section}
                  </div>
                  <p>{issue.problem}</p>
                  <p className="text-[11px] text-muted-foreground">{issue.fix}</p>
                </article>
              ))}

          {/* Content Quality Observations */}
          {(filter === "all" || filter === "quality") &&
            (doc?.quality || []).map((q, idx) => (
              <article key={`q-${idx}`} className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-3 text-xs space-y-1">
                <div className="font-semibold capitalize">{q.section.replaceAll("_", " ")}</div>
                <p>{q.observation}</p>
                <p className="text-[11px] text-muted-foreground">{q.question}</p>
              </article>
            ))}

          {/* Interactive Suggestions */}
          {(filter === "all" || filter === "suggestions") &&
            (doc?.suggestions || []).map((s, idx) => {
              const status = decisions[String(idx)];
              return (
                <article key={`s-${idx}`} className="rounded-xl border border-border p-3 text-xs space-y-2">
                  <div className="text-muted-foreground line-through">{s.original}</div>
                  <div className="text-emerald-400 font-medium">{s.suggested}</div>
                  <div className="text-[11px] text-muted-foreground">{s.reason}</div>
                  <div className="flex items-center gap-2 pt-1">
                    {status ? (
                      <span className="text-[11px] capitalize font-semibold text-violet-300">{status}</span>
                    ) : (
                      <>
                        <button
                          onClick={() => acceptSuggestion(s, idx)}
                          disabled={!draftText.includes(s.original)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 px-2.5 py-1 text-white font-semibold"
                        >
                          <Check className="h-3 w-3" /> Accept
                        </button>
                        <button
                          onClick={() => rejectSuggestion(idx)}
                          className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 hover:bg-muted"
                        >
                          <X className="h-3 w-3" /> Reject
                        </button>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
        </aside>
      </div>
    </main>
  );
}
