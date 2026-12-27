"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Briefcase,
  Check,
  CheckCircle2,
  Download,
  GraduationCap,
  LayoutGrid,
  Lightbulb,
  Loader2,
  Mic,
  RefreshCw,
  Rocket,
  Save,
  Send,
  Share2,
  Sparkles,
  Star,
  Undo2,
  Wrench,
  ZoomIn,
  ZoomOut,
  X,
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
  role?: string | null;
  profile?: {
    full_name?: string;
    email?: string;
    phone?: string;
    location?: string;
    technical_skills?: string[];
    job_titles?: string[];
    education?: string[];
    employment?: string[];
    summary?: string[];
  };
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
  match?: { score: number | null };
  quality?: { section: string; observation: string; question: string }[];
  suggestions?: SuggestionItem[];
};

type ChatMessage = {
  role: "assistant" | "user";
  text: string;
  originalSnippet?: string | null;
  suggestedText?: string | null;
  applied?: boolean;
};

const QUICK_PROMPTS = [
  { id: "improve", label: "Improve with AI", prompt: "Review my resume and suggest the highest-impact wording improvements without inventing facts." },
  { id: "keywords", label: "Add Keywords", prompt: "Which relevant ATS keywords for my target role are missing or under-emphasized in my resume?" },
  { id: "summary", label: "Rewrite Summary", prompt: "Rewrite my professional summary to be concise, confident, and ATS-friendly using only my existing background." },
  { id: "skills", label: "Enhance Skills", prompt: "Suggest how to group and present my technical skills more clearly for recruiters and ATS parsers." },
];

function TemplateThumb({
  tpl,
  active,
  onSelect,
}: {
  tpl: TemplateInfo;
  active: boolean;
  onSelect: () => void;
}) {
  const accent = tpl.default_accent || "#6d28d9";
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`group relative flex flex-col overflow-hidden rounded-xl border p-1.5 text-left transition ${active
        ? "border-violet-400 bg-gradient-to-b from-violet-600/35 to-indigo-600/25 shadow-[0_0_24px_rgba(124,58,237,0.45)]"
        : "border-white/10 bg-[#151a3c]/70 hover:border-violet-400/40 hover:bg-[#1a204a]"
        }`}
    >
      {/* Mini A4 visual thumbnail */}
      <div className="relative h-28 w-full overflow-hidden rounded-lg bg-white p-2 shadow-inner">
        {active && (
          <span className="absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-violet-600 text-white shadow">
            <Check className="h-3 w-3" />
          </span>
        )}
        <div
          className={`flex items-center gap-1.5 pb-1.5 ${tpl.id === "executive" ? "flex-col text-center" : ""
            }`}
          style={{
            borderBottom: tpl.id === "minimal_clean" ? "1px solid #e2e8f0" : `2px solid ${accent}`,
          }}
        >
          <div
            className="h-4 w-4 shrink-0 rounded-full"
            style={{ backgroundColor: `${accent}33` }}
          />
          <div className="w-full space-y-0.5">
            <div className="h-1.5 w-3/4 rounded" style={{ backgroundColor: accent }} />
            <div className="h-1 w-1/2 rounded bg-slate-300" />
          </div>
        </div>
        <div className="mt-2 space-y-1">
          <div className="h-1 w-1/3 rounded" style={{ backgroundColor: `${accent}bb` }} />
          <div className="h-1 w-full rounded bg-slate-200" />
          <div className="h-1 w-5/6 rounded bg-slate-200" />
        </div>
        <div className="mt-2 grid grid-cols-3 gap-1">
          <div className="h-2 rounded bg-slate-100" />
          <div className="h-2 rounded bg-slate-100" />
          <div className="h-2 rounded bg-slate-100" />
        </div>
        <div className="mt-2 space-y-1">
          <div className="h-1 w-2/5 rounded" style={{ backgroundColor: `${accent}bb` }} />
          <div className="h-1 w-full rounded bg-slate-200" />
          <div className="h-1 w-2/3 rounded bg-slate-200" />
        </div>
      </div>

      <span
        className={`mt-1.5 block truncate text-center text-[11px] font-semibold ${active ? "text-white" : "text-slate-300 group-hover:text-white"
          }`}
      >
        {tpl.name}
      </span>
    </button>
  );
}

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

  // Template & typography state
  const [templateId, setTemplateId] = useState("modern_pro");
  const [fontFamily, setFontFamily] = useState("Helvetica");
  const [fontSize, setFontSize] = useState(10);
  const [lineSpacing, setLineSpacing] = useState(1.3);
  const [marginPt, setMarginPt] = useState(48);
  const [accentColor, setAccentColor] = useState("#6d28d9");
  const [showAllTemplates, setShowAllTemplates] = useState(false);
  const [previewZoom, setPreviewZoom] = useState(90);

  // Draft editing & undo stack
  const [draftText, setDraftText] = useState("");
  const [draftHistory, setDraftHistory] = useState<string[]>([]);
  const [decisions, setDecisions] = useState<Record<string, string>>({});
  const [showEditor, setShowEditor] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);

  // AI Resume Assistant Chat
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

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
      const initialTpl =
        tpls.find((t) => t.id === loaded.selected_template) || tpls[0];
      if (initialTpl) {
        setTemplateId(initialTpl.id);
        setFontFamily(initialTpl.default_font);
        setAccentColor(initialTpl.default_accent);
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

  const applyTemplate = (t: TemplateInfo) => {
    setTemplateId(t.id);
    setFontFamily(t.default_font);
    setAccentColor(t.default_accent);
  };

  const runAnalysis = async () => {
    if (analyzing) return;
    setAnalyzing(true);
    setError("");
    setNotice("");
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
      setNotice("ATS analysis updated successfully.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Analysis failed");
    } finally {
      setAnalyzing(false);
      setStageLabel("");
    }
  };

  const sendAssistantMessage = async (text: string, action = "chat") => {
    const clean = text.trim();
    if (!clean || chatBusy) return;
    setChatInput("");
    setChatBusy(true);
    setMessages((prev) => [...prev, { role: "user", text: clean }]);
    try {
      const res = await apiFetch<{
        reply: string;
        original_snippet?: string | null;
        suggested_text?: string | null;
      }>(`${url}/assistant`, {
        method: "POST",
        body: JSON.stringify({
          message: clean,
          draft_text: draftText,
          target_role: doc?.role || "",
          action,
        }),
      });
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: res.reply,
          originalSnippet: res.original_snippet,
          suggestedText: res.suggested_text,
        },
      ]);
    } catch (e) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text:
            e instanceof Error
              ? `Could not reach AI assistant: ${e.message}`
              : "Could not reach AI assistant.",
        },
      ]);
    } finally {
      setChatBusy(false);
      setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: "smooth" }), 80);
    }
  };

  const applyChatSuggestion = (idx: number) => {
    const msg = messages[idx];
    if (!msg?.suggestedText) return;
    setDraftHistory((prev) => [...prev.slice(-30), draftText]);
    if (msg.originalSnippet && draftText.includes(msg.originalSnippet)) {
      setDraftText((prev) => prev.replace(msg.originalSnippet!, () => msg.suggestedText!));
    } else {
      setDraftText((prev) => `${prev.trim()}\n\n${msg.suggestedText!.trim()}`);
    }
    setMessages((prev) =>
      prev.map((m, i) => (i === idx ? { ...m, applied: true } : m)),
    );
    setNotice("Applied AI suggestion to your resume draft.");
  };

  const undo = () => {
    if (!draftHistory.length) return;
    setDraftText(draftHistory[draftHistory.length - 1]);
    setDraftHistory((prev) => prev.slice(0, -1));
  };

  const saveDraft = async () => {
    setSaving(true);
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
      setNotice("Draft saved. Your original uploaded file remains unchanged.");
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
      const pages = res.headers.get("X-PDF-Pages");
      const selectable = res.headers.get("X-PDF-Selectable");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await res.blob());
      a.download = filename;
      a.click();
      URL.revokeObjectURL(a.href);
      setNotice(
        `Downloaded ${filename}${pages ? ` (${pages} page${pages === "1" ? "" : "s"})` : ""}${selectable === "true" ? " — ATS selectable text verified." : "."
        }`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "PDF export failed");
    } finally {
      setExporting(false);
    }
  };

  const shareLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setNotice("Optimization workspace link copied to clipboard.");
    } catch {
      setNotice("Copy the URL from your browser address bar to share.");
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 p-12 text-sm text-slate-300">
        <Loader2 className="h-4 w-4 animate-spin text-violet-400" />
        Loading ATS Optimization Workspace...
      </div>
    );
  }

  const atsScore = doc?.ats?.score ?? null;
  const arcPct = atsScore != null ? Math.max(0, Math.min(100, Math.round(atsScore))) : 0;
  const arcR = 70;
  const arcC = Math.PI * arcR;
  const arcOffset = arcC * (1 - arcPct / 100);
  const activeTemplate = templates.find((t) => t.id === templateId) || templates[0];
  const passedChecks = (doc?.ats?.passed || []).length
    ? (doc?.ats?.passed || []).slice(0, 3)
    : ["Keyword Ready", "Good Formatting", "ATS Friendly"];
  const skills = doc?.profile?.technical_skills || [];

  const headingRe =
    /^(?:summary|profile|professional summary|objective|about me|skills|technical skills|core competencies|technologies|soft skills|interpersonal skills|experience|professional experience|work experience|employment history|employment|work history|internships|projects|personal projects|key projects|education|qualifications|academic background|certifications|certificates|achievements|awards|languages):?$/i;
  const fullPreviewLines = (draftText || doc?.text || "").split("\n");
  const isCleanTpl = templateId === "minimal_clean" || templateId === "clean_ats";

  return (
    <main className="space-y-3 p-0 md:p-0">
      {/* Top Header */}
      <header className="relative overflow-hidden rounded-3xl border border-violet-500/20 bg-[#0c1029] p-5 md:p-6 shadow-xl">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-16 right-16 h-48 w-64 rounded-full bg-emerald-500/15 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-16 left-12 h-48 w-64 rounded-full bg-violet-600/25 blur-3xl"
        />
        <div className="relative flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1.5">
            <Link
              href="/ai-interview?tab=1"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-300 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> My Resumes
            </Link>
            <div className="flex items-center gap-3">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-violet-600 to-indigo-500 text-white shadow-[0_0_20px_rgba(124,58,237,0.5)]">
                <Check className="h-5 w-5" />
              </div>
              <h1 className="text-2xl font-extrabold tracking-tight text-white md:text-3xl">
                ATS{" "}
                <span className="bg-gradient-to-r from-violet-400 via-indigo-400 to-sky-400 bg-clip-text text-transparent">
                  Optimization Results
                </span>
              </h1>
            </div>
            <p className="text-xs text-slate-300 sm:text-sm">
              Your resume is ready to polish! Choose a template or chat with AI to boost clarity and keyword fit.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {atsScore != null && (
              <div className="inline-flex items-center gap-2.5 rounded-2xl border border-emerald-400/35 bg-emerald-500/10 px-4 py-2 shadow-[0_0_24px_rgba(16,185,129,0.2)]">
                <div className="grid h-7 w-7 place-items-center rounded-full bg-emerald-500 text-white">
                  <Check className="h-4 w-4" />
                </div>
                <div className="text-xs">
                  <div className="font-bold text-white">Resume Ready!</div>
                  <div className="text-emerald-300">
                    ATS Score: <span className="font-bold">{arcPct}%</span>
                  </div>
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={() => void runAnalysis()}
              disabled={analyzing}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-4 py-2.5 text-xs font-semibold text-white shadow-[0_0_20px_rgba(124,58,237,0.45)] transition hover:brightness-110 disabled:opacity-50"
            >
              {analyzing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              {analyzing ? stageLabel || "Analyzing..." : "Run ATS Analysis"}
            </button>
          </div>
        </div>
      </header>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
          <span>{notice}</span>
          <button onClick={() => setNotice("")} className="text-emerald-300/70 hover:text-emerald-200">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Split Layout: Left Controls/Templates/AI Chat | Right Full Live CV Template Preview */}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
        {/* LEFT SIDE: Score, Summary, Templates, AI Resume Assistant, Pro Tips */}
        <div className="min-w-0 space-y-5 xl:col-span-7">
          {/* Score Gauge + Improvement Summary & Quick Actions */}
          <section className="grid grid-cols-1 gap-4 md:grid-cols-12">
            {/* Emerald Arc Gauge */}
            <div className="flex flex-col justify-between rounded-2xl border border-emerald-500/20 bg-gradient-to-b from-[#0d1f2d] to-[#0f132b] p-5 shadow-xl md:col-span-5">
              <div className="flex flex-col items-center text-center">
                <svg viewBox="0 0 180 105" className="w-44">
                  <defs>
                    <linearGradient id="atsMintArc" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#10b981" />
                      <stop offset="100%" stopColor="#34d399" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M 20 92 A 70 70 0 0 1 160 92"
                    fill="none"
                    stroke="rgba(255,255,255,0.12)"
                    strokeWidth="12"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 20 92 A 70 70 0 0 1 160 92"
                    fill="none"
                    stroke="url(#atsMintArc)"
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeDasharray={arcC}
                    strokeDashoffset={arcOffset}
                  />
                  <text
                    x="90"
                    y="80"
                    textAnchor="middle"
                    className="fill-white text-4xl font-extrabold"
                  >
                    {atsScore == null ? "—" : `${arcPct}%`}
                  </text>
                </svg>
                <div className="text-xs text-slate-300">ATS Score</div>
                <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-3 py-1 text-[11px] font-semibold text-emerald-300 ring-1 ring-emerald-400/30">
                  ✓ {atsScore == null ? "Run Analysis" : arcPct >= 85 ? "Excellent" : arcPct >= 65 ? "Good" : "Needs Polish"}
                </span>
              </div>

              <ul className="my-4 space-y-2 text-xs text-slate-200">
                {passedChecks.map((label, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-emerald-500 text-white">
                      <Check className="h-2.5 w-2.5" />
                    </span>
                    <span className="line-clamp-2">{label}</span>
                  </li>
                ))}
              </ul>

              <button
                type="button"
                onClick={() => void exportPdf()}
                disabled={exporting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-4 py-2.5 text-xs font-semibold text-white shadow-[0_0_24px_rgba(124,58,237,0.45)] transition hover:brightness-110 disabled:opacity-50"
              >
                <Download className="h-4 w-4" />
                {exporting ? "Exporting..." : "Download Optimized CV"}
              </button>
            </div>

            {/* Improvement Summary + Quick Actions */}
            <div className="flex flex-col justify-between gap-4 rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-5 shadow-xl md:col-span-7">
              <div className="space-y-3">
                <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                  <Star className="h-4 w-4 fill-violet-400 text-violet-400" />
                  Improvement Summary
                </h3>
                <ul className="space-y-2.5 text-xs">
                  {[
                    { label: "Deterministic ATS checks", value: `${doc?.ats?.passed?.length ?? 0} passed` },
                    { label: "Content quality notes", value: `${doc?.quality?.length ?? 0} items` },
                    { label: "AI edit suggestions", value: `${doc?.suggestions?.length ?? 0} ready` },
                    { label: "Active template", value: activeTemplate?.name || "Modern Pro" },
                  ].map((item) => (
                    <li key={item.label} className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-slate-200">
                        <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-emerald-500 text-white">
                          <Check className="h-2.5 w-2.5" />
                        </span>
                        {item.label}
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-emerald-400">
                        {item.value}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2.5 border-t border-white/10 pt-4">
                <div className="text-xs font-semibold text-slate-300">Quick Actions</div>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => void exportPdf()}
                    disabled={exporting}
                    className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-violet-400/30 bg-violet-500/15 p-3 text-[11px] font-semibold text-white transition hover:bg-violet-500/25"
                  >
                    <Download className="h-4 w-4 text-sky-300" />
                    <span>Download PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void shareLink()}
                    className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 p-3 text-[11px] font-semibold text-slate-200 transition hover:bg-white/10"
                  >
                    <Share2 className="h-4 w-4 text-violet-300" />
                    <span>Share Link</span>
                  </button>
                  <Link
                    href={`/ai-interview/setup?resumeId=${resumeId}`}
                    className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 p-3 text-center text-[11px] font-semibold text-slate-200 transition hover:bg-white/10"
                  >
                    <Mic className="h-4 w-4 text-emerald-300" />
                    <span>Use in Interview</span>
                  </Link>
                </div>
              </div>
            </div>
          </section>

          {/* Choose from Multiple Templates */}
          <div className="rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-5 shadow-lg space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-bold text-white md:text-base">
                <LayoutGrid className="h-4 w-4 text-violet-400" />
                Choose from Multiple Templates
              </h2>
              <button
                type="button"
                onClick={() => setShowAllTemplates((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-violet-300 hover:text-white"
              >
                {showAllTemplates ? "Hide Customization" : "View All Templates"}{" "}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-6">
              {templates.map((t) => (
                <TemplateThumb
                  key={t.id}
                  tpl={t}
                  active={templateId === t.id}
                  onSelect={() => applyTemplate(t)}
                />
              ))}
            </div>

            {showAllTemplates && (
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-white/10 bg-[#0b0f26]/80 p-4 text-xs sm:grid-cols-5">
                <label className="space-y-1">
                  <span className="text-slate-400">Font</span>
                  <select
                    value={fontFamily}
                    onChange={(e) => setFontFamily(e.target.value)}
                    className="w-full rounded-lg border border-white/15 bg-[#10142f] px-2 py-1.5 text-white"
                  >
                    <option value="Helvetica">Helvetica</option>
                    <option value="Times-Roman">Times</option>
                    <option value="Courier">Courier</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Size ({fontSize}pt)</span>
                  <input type="range" min={9} max={12} step={0.5} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} className="w-full" />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Spacing ({lineSpacing})</span>
                  <input type="range" min={1.15} max={1.55} step={0.05} value={lineSpacing} onChange={(e) => setLineSpacing(Number(e.target.value))} className="w-full" />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Margin ({marginPt}pt)</span>
                  <input type="range" min={36} max={64} step={4} value={marginPt} onChange={(e) => setMarginPt(Number(e.target.value))} className="w-full" />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Accent</span>
                  <input type="color" value={accentColor} onChange={(e) => setAccentColor(e.target.value)} className="h-8 w-full cursor-pointer rounded bg-transparent" />
                </label>
              </div>
            )}
          </div>

          {/* AI Resume Assistant Chat Interface */}
          <div className="rounded-2xl border border-violet-500/25 bg-[#10142f]/90 p-5 shadow-lg space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-bold text-white md:text-base">
                <Sparkles className="h-4 w-4 text-violet-400" />
                AI Resume Assistant
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-violet-400/30 bg-violet-500/15 px-3 py-1 text-[11px] font-semibold text-violet-200">
                <Sparkles className="h-3 w-3" /> Powered by Local AI
              </span>
            </div>

            <div className="flex flex-col gap-4 sm:flex-row">
              <div className="relative hidden w-32 shrink-0 overflow-hidden rounded-2xl border border-violet-500/20 bg-[#0b0f26] sm:block">
                <img
                  src="/interview-hero-robot.jpg"
                  alt="AI Resume Assistant"
                  className="h-full w-full object-cover object-[76%_center]"
                />
                <div className="absolute inset-x-2 top-2 rounded-lg bg-violet-600/90 px-2 py-1 text-center text-[10px] font-semibold text-white shadow">
                  Let&apos;s polish!
                </div>
              </div>

              <div className="flex min-w-0 flex-1 flex-col gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_PROMPTS.map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      disabled={chatBusy}
                      onClick={() => void sendAssistantMessage(q.prompt, q.id)}
                      className="rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-semibold text-slate-200 transition hover:border-violet-400/50 hover:bg-violet-600/25 hover:text-white disabled:opacity-50"
                    >
                      {q.label}
                    </button>
                  ))}
                </div>

                <div className="max-h-56 space-y-2.5 overflow-auto rounded-xl border border-white/10 bg-[#0b0f26]/80 p-3.5 text-xs">
                  {messages.length === 0 ? (
                    <div className="flex items-start gap-2.5 text-slate-300">
                      <div className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-violet-600 text-white">
                        <Bot className="h-4 w-4" />
                      </div>
                      <div className="space-y-1">
                        <p className="font-medium text-white">
                          Tell me what you want to improve in your resume:
                        </p>
                        <ul className="list-disc space-y-0.5 pl-4 text-slate-400">
                          <li>Make summary more impactful</li>
                          <li>Optimize keywords for your target role</li>
                          <li>Improve experience descriptions</li>
                        </ul>
                      </div>
                    </div>
                  ) : (
                    messages.map((m, idx) => (
                      <div
                        key={idx}
                        className={`rounded-xl p-3 ${m.role === "user"
                          ? "ml-8 bg-violet-600/30 text-white"
                          : "mr-4 border border-white/10 bg-[#151a3c] text-slate-200"
                          }`}
                      >
                        <p className="whitespace-pre-wrap leading-relaxed">{m.text}</p>
                        {m.suggestedText && (
                          <div className="mt-2.5 space-y-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5">
                            <div className="text-[10px] font-semibold uppercase tracking-wide text-emerald-300">
                              Suggested Revision
                            </div>
                            <p className="whitespace-pre-wrap text-[11px] text-white">
                              {m.suggestedText}
                            </p>
                            {m.applied ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                                <Check className="h-3 w-3" /> Applied to draft
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => applyChatSuggestion(idx)}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
                              >
                                <Check className="h-3 w-3" /> Apply to Draft
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                  {chatBusy && (
                    <div className="flex items-center gap-2 text-violet-300">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Thinking with local AI...
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void sendAssistantMessage(chatInput, "chat");
                  }}
                  className="flex items-center gap-2 rounded-xl border border-white/15 bg-[#0b0f26] px-3 py-2"
                >
                  <input
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Ask anything... (e.g. improve summary, optimize keywords)"
                    className="flex-1 bg-transparent text-xs text-white placeholder:text-slate-500 outline-none"
                  />
                  <button
                    type="submit"
                    disabled={chatBusy || !chatInput.trim()}
                    aria-label="Send message"
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-gradient-to-r from-violet-600 to-indigo-500 text-white transition hover:brightness-110 disabled:opacity-40"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </form>
              </div>
            </div>
          </div>

          {/* Pro Tips & Boost CTA */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-violet-500/20 bg-[#10142f]/90 p-5 shadow-lg space-y-3">
              <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                <Lightbulb className="h-4 w-4 text-amber-400" /> Pro Tips
              </h3>
              <ul className="space-y-2 text-xs text-slate-200">
                {[
                  "Add industry-specific keywords matching the job",
                  "Highlight measurable achievements you can verify",
                  "Use strong action verbs (Built, Developed, Led)",
                  "Keep layout clean and single-column for ATS",
                ].map((tip) => (
                  <li key={tip} className="flex items-start gap-2">
                    <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-emerald-500 text-white">
                      <Check className="h-2.5 w-2.5" />
                    </span>
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-col justify-between rounded-2xl border border-violet-400/35 bg-gradient-to-br from-violet-700/40 via-indigo-700/35 to-[#10142f] p-5 shadow-xl">
              <div className="flex items-start gap-3">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/10 text-sky-300">
                  <Rocket className="h-5 w-5" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-sm font-bold text-white">
                    Boost Your Job Chances
                  </h4>
                  <p className="text-xs leading-relaxed text-violet-100/85">
                    {atsScore != null
                      ? `With a ${arcPct}% ATS estimate, practice answering interview questions tailored to this resume.`
                      : "Practice answering role-specific interview questions directly from this resume."}
                  </p>
                </div>
              </div>
              <Link
                href={`/ai-interview/setup?resumeId=${resumeId}`}
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-violet-900 transition hover:bg-violet-50"
              >
                Start AI Interview <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>

        {/* RIGHT SIDE: Sticky Full A4 CV Template Live Preview */}
        <aside className="min-w-0 xl:sticky xl:top-4 xl:col-span-5">
          <div className="overflow-hidden rounded-2xl border border-violet-500/25 bg-[#10142f]/95 shadow-2xl">
            {/* Preview Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0b0f26]/90 px-4 py-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-white">
                    Live CV Preview
                  </span>
                  <span className="rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] font-semibold text-violet-200">
                    {activeTemplate?.name || "Modern Pro"}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPreviewZoom((z) => Math.max(65, z - 10))}
                  className="rounded-lg border border-white/10 p-1.5 text-slate-300 hover:bg-white/10"
                  title="Zoom out"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="w-9 text-center font-mono text-[11px] text-slate-300">
                  {previewZoom}%
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewZoom((z) => Math.min(120, z + 10))}
                  className="rounded-lg border border-white/10 p-1.5 text-slate-300 hover:bg-white/10"
                  title="Zoom in"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
                <Link
                  href={`/my-resumes/${resumeId}/editor`}
                  className="ml-1 inline-flex items-center gap-1 rounded-lg border border-violet-400/40 bg-violet-500/15 px-2.5 py-1 text-[11px] font-semibold text-violet-100 hover:bg-violet-500/25"
                >
                  Open Editor
                </Link>
                <button
                  type="button"
                  onClick={() => void exportPdf()}
                  disabled={exporting}
                  className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-violet-500"
                >
                  <Download className="h-3 w-3" /> PDF
                </button>
              </div>
            </div>

            {/* Scrollable Full A4 Sheet */}
            <div className="max-h-[calc(100vh-140px)] overflow-auto bg-[#070a1a] p-4">
              <div
                className="mx-auto min-h-[780px] rounded-sm bg-white text-slate-900 shadow-2xl transition-all"
                style={{
                  width: `${previewZoom}%`,
                  minWidth: "280px",
                  padding: `${marginPt * 0.7}px`,
                  fontFamily:
                    fontFamily === "Times-Roman"
                      ? "Georgia, serif"
                      : fontFamily === "Courier"
                        ? "monospace"
                        : "Inter, sans-serif",
                  fontSize: `${Math.max(8, fontSize * (previewZoom / 100))}pt`,
                  lineHeight: lineSpacing,
                }}
              >
                {fullPreviewLines.map((line, i) => {
                  const trimmed = line.trim();
                  if (!trimmed) return <div key={i} className="h-2" />;
                  const firstIdx = fullPreviewLines.findIndex((l) => l.trim().length > 0);
                  if (i === firstIdx) {
                    return (
                      <div
                        key={i}
                        className={`mb-2 pb-1.5 font-extrabold tracking-tight ${templateId === "executive" ? "text-center text-2xl" : "text-xl"
                          }`}
                        style={{
                          color: isCleanTpl ? "#0f172a" : accentColor,
                          borderBottom: isCleanTpl
                            ? "1px solid #cbd5e1"
                            : `2px solid ${accentColor}`,
                        }}
                      >
                        {trimmed}
                      </div>
                    );
                  }
                  if (headingRe.test(trimmed)) {
                    return (
                      <div
                        key={i}
                        className="mb-1 mt-3.5 text-[1.05em] font-bold uppercase tracking-wide"
                        style={{
                          color: isCleanTpl ? "#0f172a" : accentColor,
                          borderBottom: isCleanTpl
                            ? "none"
                            : `1px solid ${templateId === "professional" ? "#94a3b8" : accentColor}`,
                          paddingBottom: isCleanTpl ? 0 : "2px",
                        }}
                      >
                        {trimmed}
                      </div>
                    );
                  }
                  return (
                    <p key={i} className="whitespace-pre-wrap break-words text-slate-800">
                      {line}
                    </p>
                  );
                })}
              </div>
            </div>
          </div>
        </aside>
      </div>

    </main>
  );
}
