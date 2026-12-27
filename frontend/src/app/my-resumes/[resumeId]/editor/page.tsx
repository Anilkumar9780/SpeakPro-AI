"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Bold,
  Bot,
  Check,
  Download,
  Italic,
  List,
  Loader2,
  Minus,
  Plus,
  Redo2,
  Save,
  Send,
  Sparkles,
  Trash2,
  Underline,
  Undo2,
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

type ResumeData = {
  id: number;
  name: string;
  text?: string;
  draft_text?: string;
  selected_template?: string;
  role?: string | null;
  profile?: { full_name?: string };
  ats?: {
    score: number | null;
    issues?: { severity: string; section: string; problem: string; fix: string }[];
  };
  suggestions?: { original: string; suggested: string; reason: string }[];
};

type LineStyle = {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  align?: "left" | "center" | "right";
  color?: string;
};

type ChatMessage = {
  role: "assistant" | "user";
  text: string;
  action?: string;
  originalSnippet?: string | null;
  suggestedText?: string | null;
  applied?: boolean;
};

const FONT_OPTIONS = [
  { label: "Inter", css: "Inter, sans-serif", pdf: "Helvetica" },
  { label: "Plus Jakarta Sans", css: "'Plus Jakarta Sans', sans-serif", pdf: "Helvetica" },
  { label: "Arial / Helvetica", css: "Helvetica, Arial, sans-serif", pdf: "Helvetica" },
  { label: "Georgia", css: "Georgia, serif", pdf: "Times-Roman" },
  { label: "Times New Roman", css: "'Times New Roman', Times, serif", pdf: "Times-Roman" },
  { label: "Courier Mono", css: "'Courier New', Courier, monospace", pdf: "Courier" },
];

const HEADING_RE =
  /^(?:summary|profile|professional summary|objective|about me|skills|technical skills|core competencies|technologies|soft skills|interpersonal skills|experience|professional experience|work experience|employment history|employment|work history|internships|projects|personal projects|key projects|education|qualifications|academic background|certifications|certificates|achievements|awards|languages):?$/i;

const QUICK_CHIPS = [
  { id: "summary", label: "Rewrite Summary", prompt: "Rewrite my professional summary to be sharper and more ATS-friendly using only real facts." },
  { id: "keywords", label: "Add Keywords", prompt: "Suggest relevant ATS keywords I should highlight based on my existing experience." },
  { id: "verbs", label: "Stronger Verbs", prompt: "Improve my experience bullet lines with stronger action verbs without inventing numbers." },
  { id: "grammar", label: "Fix Grammar", prompt: "Fix any grammar, punctuation, or awkward phrasing issues while preserving all facts." },
  { id: "concise", label: "Make Concise", prompt: "Shorten wordy sentences so recruiters can scan my resume quickly." },
  { id: "ats", label: "ATS Polish", prompt: "Check my resume formatting and wording for optimal ATS readability." },
];

function AutoTextarea({
  value,
  onChange,
  onFocus,
  onBlur,
  onKeyDown,
  className,
  style,
  placeholder,
}: {
  value: string;
  onChange: (val: string) => void;
  onFocus: () => void;
  onBlur: () => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  className: string;
  style?: React.CSSProperties;
  placeholder?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value, style?.fontSize, style?.lineHeight, style?.fontFamily]);

  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onFocus={onFocus}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
      placeholder={placeholder}
      className={`block w-full resize-none overflow-hidden whitespace-pre-wrap break-words bg-transparent outline-none ${className}`}
      style={style}
    />
  );
}

/** Merge wrapped PDF lines inside a section so paragraphs wrap naturally on canvas. */
function smartReplaceText(
  lines: string[],
  orig: string | null | undefined,
  replacement: string,
  action?: string,
): string[] {
  const joined = lines.join("\n");
  if (orig && joined.includes(orig)) {
    return joined.replace(orig, () => replacement.trim()).split("\n");
  }

  // Fuzzy section replacement for Rewrite Summary
  if (action === "summary") {
    const sumIdx = lines.findIndex((l) =>
      /^(?:summary|profile|professional summary|objective|about me):?$/i.test(l.trim()),
    );
    if (sumIdx !== -1) {
      let endIdx = lines.length;
      for (let i = sumIdx + 1; i < lines.length; i++) {
        if (HEADING_RE.test(lines[i].trim())) {
          endIdx = i;
          break;
        }
      }
      return [
        ...lines.slice(0, sumIdx + 1),
        replacement.trim(),
        "",
        ...lines.slice(endIdx),
      ];
    }
  }

  // Normalized whitespace fuzzy match fallback
  if (orig) {
    const norm = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();
    const target = norm(orig);
    if (target.length > 15) {
      const idx = lines.findIndex((l) => {
        const nl = norm(l);
        return nl.length > 12 && (target.includes(nl) || nl.includes(target.slice(0, 30)));
      });
      if (idx !== -1) {
        const next = [...lines];
        next[idx] = replacement.trim();
        return next;
      }
    }
  }

  return [...lines, replacement.trim()];
}

export default function CanvaResumeEditorPage() {
  const { resumeId } = useParams<{ resumeId: string }>();
  const url = `/api/v1/resumes/${resumeId}`;

  const [doc, setDoc] = useState<ResumeData | null>(null);
  const [templates, setTemplates] = useState<TemplateInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  // Editable lines + per-line Canva styling
  const [lines, setLines] = useState<string[]>([]);
  const [lineStyles, setLineStyles] = useState<Record<number, LineStyle>>({});
  const [past, setPast] = useState<string[][]>([]);
  const [future, setFuture] = useState<string[][]>([]);
  const [activeLineIdx, setActiveLineIdx] = useState<number | null>(null);

  // Global document styling
  const [templateId, setTemplateId] = useState("modern_pro");
  const [fontIdx, setFontIdx] = useState(0);
  const [fontSize, setFontSize] = useState(10);
  const [lineSpacing, setLineSpacing] = useState(1.35);
  const [marginPt, setMarginPt] = useState(44);
  const [accentColor, setAccentColor] = useState("#6d28d9");
  const [zoom, setZoom] = useState(100);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);

  // AI Assistant chat state
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    Promise.all([
      apiFetch<TemplateInfo[]>("/api/v1/resumes/templates"),
      apiFetch<ResumeData>(url),
    ])
      .then(async ([tpls, data]) => {
        if (!alive) return;
        setTemplates(tpls || []);
        let loaded = data;
        if (!loaded.text) {
          await apiFetch(`${url}/extract`, { method: "POST" });
          loaded = await apiFetch<ResumeData>(url);
        }
        setDoc(loaded);
        const text =
          loaded.draft_text ||
          loaded.text ||
          "Your Name\nSummary\nAdd your summary here.";
        setLines(text.split("\n"));
        const tpl =
          tpls.find((t) => t.id === loaded.selected_template) || tpls[0];
        if (tpl) {
          setTemplateId(tpl.id);
          setAccentColor(tpl.default_accent);
          const fIdx = FONT_OPTIONS.findIndex((f) => f.pdf === tpl.default_font);
          if (fIdx >= 0) setFontIdx(fIdx);
        }
      })
      .catch((e) => setError(String(e)))
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [resumeId]);

  const draftText = lines.join("\n");
  const activeStyle = activeLineIdx != null ? lineStyles[activeLineIdx] || {} : {};
  const activeFont = FONT_OPTIONS[fontIdx] || FONT_OPTIONS[0];

  const pushHistory = (next: string[]) => {
    setPast((p) => [...p.slice(-30), lines]);
    setFuture([]);
    setLines(next);
  };

  const toggleLineStyle = (patch: Partial<LineStyle>) => {
    if (activeLineIdx == null) {
      setNotice("Click any line on the CV first to apply formatting.");
      return;
    }
    setLineStyles((prev) => ({
      ...prev,
      [activeLineIdx]: { ...prev[activeLineIdx], ...patch },
    }));
  };

  const updateLine = (idx: number, val: string) => {
    const next = [...lines];
    next[idx] = val;
    setLines(next);
  };

  const addLineAfter = (idx: number) => {
    const next = [...lines];
    next.splice(idx + 1, 0, "");
    pushHistory(next);
    setActiveLineIdx(idx + 1);
  };

  const removeLine = (idx: number) => {
    if (lines.length <= 1) return;
    pushHistory(lines.filter((_, i) => i !== idx));
    setActiveLineIdx(null);
  };

  const moveLine = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= lines.length) return;
    const next = [...lines];
    [next[idx], next[target]] = [next[target], next[idx]];
    pushHistory(next);
    setActiveLineIdx(target);
  };

  const undo = () => {
    if (!past.length) return;
    setFuture((f) => [lines, ...f]);
    setLines(past[past.length - 1]);
    setPast((p) => p.slice(0, -1));
  };

  const redo = () => {
    if (!future.length) return;
    setPast((p) => [...p, lines]);
    setLines(future[0]);
    setFuture((f) => f.slice(1));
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
          suggestion_decisions: {},
        }),
      });
      setNotice("Saved! Original uploaded file remains unchanged.");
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
          font_family: activeFont.pdf,
          font_size: fontSize,
          line_spacing: lineSpacing,
          margin_pt: marginPt,
          accent_color: accentColor,
          filename,
        }),
      });
      if (!res.ok) throw new Error(`Export failed (${res.status})`);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await res.blob());
      a.download = filename;
      a.click();
      URL.revokeObjectURL(a.href);
      setNotice(`Exported ${filename}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "PDF export failed");
    } finally {
      setExporting(false);
    }
  };

  const sendChat = async (text: string, action = "chat") => {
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
          action,
          originalSnippet: res.original_snippet,
          suggestedText: res.suggested_text,
        },
      ]);
    } catch (e) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: `AI Assistant error: ${String(e)}` },
      ]);
    } finally {
      setChatBusy(false);
      setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: "smooth" }), 80);
    }
  };

  const applyRewrite = (
    orig: string | null | undefined,
    replacement: string,
    action?: string,
  ) => {
    pushHistory(smartReplaceText(lines, orig, replacement, action));
    setNotice("Applied change directly to your CV canvas!");
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 p-12 text-sm text-slate-300">
        <Loader2 className="h-4 w-4 animate-spin text-violet-400" />
        Opening CV Editor...
      </div>
    );
  }

  const isCleanTpl = templateId === "minimal_clean" || templateId === "clean_ats";
  const firstNonEmpty = lines.findIndex((l) => l.trim().length > 0);
  const keySuggestions = doc?.suggestions || [];

  return (
    <main className="flex h-[calc(100vh-84px)] flex-col overflow-hidden bg-[#090c1f] text-slate-100">
      {/* Top Studio Bar */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-violet-500/20 bg-[#0d112b] px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href={`/my-resumes/${resumeId}/optimize`}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-violet-200 hover:bg-white/10"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Results
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-bold text-white">
              {doc?.name || "CV Editor"}
            </h1>
            <p className="text-[10px] text-slate-400">
              Click any block to edit text, format like Canva, or polish with AI
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Template"
            value={templateId}
            onChange={(e) => {
              const t = templates.find((item) => item.id === e.target.value);
              if (t) {
                setTemplateId(t.id);
                setAccentColor(t.default_accent);
              }
            }}
            className="rounded-lg border border-white/15 bg-[#121738] px-2.5 py-1.5 text-xs text-white outline-none"
          >
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={undo}
            disabled={!past.length}
            title="Undo"
            className="rounded-lg border border-white/10 p-1.5 text-slate-200 hover:bg-white/10 disabled:opacity-40"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={!future.length}
            title="Redo"
            className="rounded-lg border border-white/10 p-1.5 text-slate-200 hover:bg-white/10 disabled:opacity-40"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void saveDraft()}
            disabled={saving}
            className="inline-flex items-center gap-1 rounded-lg border border-violet-400/35 bg-violet-500/15 px-3 py-1.5 text-xs font-semibold text-violet-100 hover:bg-violet-500/25 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" /> {saving ? "Saving..." : "Save"}
          </button>
          <button
            type="button"
            onClick={() => void exportPdf()}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-indigo-500 px-3.5 py-1.5 text-xs font-semibold text-white shadow-[0_0_16px_rgba(124,58,237,0.45)] hover:brightness-110 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" /> Download PDF
          </button>
        </div>
      </header>

      {(notice || error) && (
        <div
          className={`flex shrink-0 items-center justify-between px-4 py-1.5 text-xs ${
            error
              ? "border-b border-rose-500/30 bg-rose-500/15 text-rose-300"
              : "border-b border-emerald-500/25 bg-emerald-500/15 text-emerald-300"
          }`}
        >
          <span>{error || notice}</span>
          <button
            onClick={() => {
              setError("");
              setNotice("");
            }}
            className="text-[11px] opacity-75 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Split Workspace */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* LEFT: AI Resume Assistant & Key Suggestions */}
        <aside className="flex w-full shrink-0 flex-col border-b border-violet-500/20 bg-[#0d112b] lg:w-[390px] xl:w-[420px] lg:border-b-0 lg:border-r">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <h2 className="flex items-center gap-2 text-xs font-bold text-white">
              <Sparkles className="h-4 w-4 text-violet-400" /> AI Resume Assistant
            </h2>
            {doc?.ats?.score != null && (
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300 ring-1 ring-emerald-400/30">
                ATS {doc.ats.score}%
              </span>
            )}
          </div>

          <div className="min-h-0 flex-1 space-y-3 overflow-auto p-3.5 text-xs">
            {/* Quick Chips */}
            <div className="flex flex-wrap gap-1.5">
              {QUICK_CHIPS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  disabled={chatBusy}
                  onClick={() => void sendChat(c.prompt, c.id)}
                  className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition hover:border-violet-400/50 hover:bg-violet-600/25 disabled:opacity-50"
                >
                  {c.label}
                </button>
              ))}
            </div>

            {/* Key Improvement Suggestions */}
            {(keySuggestions.length > 0 || (doc?.ats?.issues || []).length > 0) && (
              <div className="space-y-2 rounded-xl border border-violet-500/20 bg-[#13183b]/80 p-3">
                <div className="text-[11px] font-bold text-violet-200">
                  Key Improvement Suggestions
                </div>
                {keySuggestions.slice(0, 3).map((s, i) => (
                  <div
                    key={i}
                    className="space-y-1.5 rounded-lg border border-white/10 bg-[#0b0f26] p-2.5"
                  >
                    <p className="text-[11px] text-slate-300">{s.reason}</p>
                    <p className="line-clamp-2 text-[11px] font-medium text-emerald-300">
                      {s.suggested}
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => applyRewrite(s.original, s.suggested)}
                        className="rounded-md bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-emerald-500"
                      >
                        Apply
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void sendChat(
                            `Refine this resume line: "${s.original}" -> "${s.suggested}"`,
                          )
                        }
                        className="rounded-md border border-white/15 px-2 py-0.5 text-[10px] text-slate-200 hover:bg-white/10"
                      >
                        Ask AI
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Chat Thread */}
            <div className="space-y-2.5">
              {messages.length === 0 ? (
                <div className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-[#13183b]/60 p-3 text-slate-300">
                  <div className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-violet-600 text-white">
                    <Bot className="h-4 w-4" />
                  </div>
                  <p className="leading-relaxed">
                    Select any line on the CV and click the <strong>✨</strong> button to rewrite it inline, or chat with me here to improve any section!
                  </p>
                </div>
              ) : (
                messages.map((m, idx) => (
                  <div
                    key={idx}
                    className={`rounded-xl p-3 ${
                      m.role === "user"
                        ? "ml-6 bg-violet-600/30 text-white"
                        : "mr-2 border border-white/10 bg-[#14193d] text-slate-200"
                    }`}
                  >
                    <p className="whitespace-pre-wrap leading-relaxed">{m.text}</p>
                    {m.suggestedText && (
                      <div className="mt-2 space-y-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5">
                        <p className="whitespace-pre-wrap text-[11px] text-white">
                          {m.suggestedText}
                        </p>
                        {m.applied ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-400">
                            <Check className="h-3 w-3" /> Applied to CV
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              applyRewrite(
                                m.originalSnippet,
                                m.suggestedText!,
                                m.action,
                              );
                              setMessages((prev) =>
                                prev.map((x, j) =>
                                  j === idx ? { ...x, applied: true } : x,
                                ),
                              );
                            }}
                            className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-emerald-500"
                          >
                            <Check className="h-3 w-3" /> Apply to CV
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
              {chatBusy && (
                <div className="flex items-center gap-2 text-violet-300">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Generating suggestion...
                </div>
              )}
              <div ref={chatEndRef} />
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendChat(chatInput);
            }}
            className="flex shrink-0 items-center gap-2 border-t border-white/10 bg-[#0b0f26] p-3"
          >
            <input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Tell AI what to improve..."
              className="flex-1 rounded-xl border border-white/15 bg-[#121738] px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:border-violet-400"
            />
            <button
              type="submit"
              disabled={chatBusy || !chatInput.trim()}
              aria-label="Send message"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 text-white hover:brightness-110 disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </aside>

        {/* RIGHT: Rich Canva Formatting Toolbar + Wrapping Editable A4 Canvas */}
        <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-[#070a18]">
          {/* Rich Canva Toolbar */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0b0f26]/95 px-3 py-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5">
              {/* Font family */}
              <select
                aria-label="Font family"
                value={fontIdx}
                onChange={(e) => setFontIdx(Number(e.target.value))}
                className="rounded-md border border-white/15 bg-[#121738] px-2 py-1 text-white outline-none"
              >
                {FONT_OPTIONS.map((f, idx) => (
                  <option key={f.label} value={idx}>
                    {f.label}
                  </option>
                ))}
              </select>

              {/* Size -/+ */}
              <div className="flex items-center rounded-md border border-white/15 bg-[#121738]">
                <button
                  type="button"
                  onClick={() => setFontSize((s) => Math.max(8, s - 0.5))}
                  className="px-1.5 py-1 text-slate-300 hover:text-white"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="w-8 text-center font-mono text-white">
                  {fontSize}
                </span>
                <button
                  type="button"
                  onClick={() => setFontSize((s) => Math.min(13, s + 0.5))}
                  className="px-1.5 py-1 text-slate-300 hover:text-white"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>

              {/* Bold / Italic / Underline */}
              <div className="flex items-center gap-0.5 rounded-md border border-white/10 bg-white/5 p-0.5">
                <button
                  type="button"
                  title="Bold selected line"
                  onClick={() => toggleLineStyle({ bold: !activeStyle.bold })}
                  className={`rounded p-1 ${
                    activeStyle.bold ? "bg-violet-600 text-white" : "text-slate-300 hover:bg-white/10"
                  }`}
                >
                  <Bold className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Italic selected line"
                  onClick={() => toggleLineStyle({ italic: !activeStyle.italic })}
                  className={`rounded p-1 ${
                    activeStyle.italic ? "bg-violet-600 text-white" : "text-slate-300 hover:bg-white/10"
                  }`}
                >
                  <Italic className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Underline selected line"
                  onClick={() => toggleLineStyle({ underline: !activeStyle.underline })}
                  className={`rounded p-1 ${
                    activeStyle.underline ? "bg-violet-600 text-white" : "text-slate-300 hover:bg-white/10"
                  }`}
                >
                  <Underline className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Alignment */}
              <div className="flex items-center gap-0.5 rounded-md border border-white/10 bg-white/5 p-0.5">
                {(
                  [
                    { id: "left", Icon: AlignLeft },
                    { id: "center", Icon: AlignCenter },
                    { id: "right", Icon: AlignRight },
                  ] as const
                ).map(({ id, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    title={`Align ${id}`}
                    onClick={() => toggleLineStyle({ align: id })}
                    className={`rounded p-1 ${
                      (activeStyle.align || "left") === id
                        ? "bg-violet-600 text-white"
                        : "text-slate-300 hover:bg-white/10"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </button>
                ))}
              </div>

              {/* Bullet toggle & Uppercase */}
              <button
                type="button"
                title="Toggle bullet"
                onClick={() => {
                  if (activeLineIdx == null) return;
                  const cur = lines[activeLineIdx];
                  updateLine(
                    activeLineIdx,
                    cur.startsWith("• ") ? cur.slice(2) : `• ${cur}`,
                  );
                }}
                className="rounded-md border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:bg-white/10"
              >
                <List className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Toggle UPPERCASE"
                onClick={() => {
                  if (activeLineIdx == null) return;
                  const cur = lines[activeLineIdx];
                  updateLine(
                    activeLineIdx,
                    cur === cur.toUpperCase() ? cur.toLowerCase() : cur.toUpperCase(),
                  );
                }}
                className="rounded-md border border-white/10 bg-white/5 px-2 py-1 font-bold text-slate-300 hover:bg-white/10"
              >
                AA
              </button>

              {/* Colors & spacing */}
              <label className="flex items-center gap-1 text-slate-400" title="Accent color">
                <span>Accent</span>
                <input
                  type="color"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="h-6 w-6 cursor-pointer rounded bg-transparent"
                />
              </label>
              <label className="flex items-center gap-1 text-slate-400" title="Line spacing">
                <span>LH</span>
                <input
                  type="range"
                  min={1.15}
                  max={1.6}
                  step={0.05}
                  value={lineSpacing}
                  onChange={(e) => setLineSpacing(Number(e.target.value))}
                  className="w-12"
                />
              </label>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(70, z - 10))}
                className="rounded-md border border-white/10 p-1 text-slate-300 hover:bg-white/10"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="w-9 text-center font-mono text-slate-300">
                {zoom}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(120, z + 10))}
                className="rounded-md border border-white/10 p-1 text-slate-300 hover:bg-white/10"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Scrollable Editable A4 Page */}
          <div
            className="min-h-0 flex-1 overflow-auto p-6"
            style={{
              backgroundImage:
                "radial-gradient(rgba(139,92,246,0.14) 1px, transparent 1px)",
              backgroundSize: "18px 18px",
            }}
          >
            <div
              className="mx-auto min-h-[1000px] rounded-sm bg-white text-slate-900 shadow-[0_24px_70px_rgba(0,0,0,0.65)] transition-all"
              style={{
                width: `${Math.round(780 * (zoom / 100))}px`,
                maxWidth: "100%",
                padding: `${marginPt}px`,
                fontFamily: activeFont.css,
                fontSize: `${fontSize * (zoom / 100)}pt`,
                lineHeight: lineSpacing,
              }}
            >
              {lines.map((line, i) => {
                const isFirst = i === firstNonEmpty;
                const isHeading = !isFirst && HEADING_RE.test(line.trim());
                const isActive = activeLineIdx === i;
                const st = lineStyles[i] || {};

                return (
                  <div
                    key={i}
                    className={`group relative -mx-1.5 rounded px-1.5 py-0.5 transition ${
                      isActive
                        ? "bg-violet-50/90 ring-1 ring-violet-400"
                        : "hover:bg-slate-50/90"
                    }`}
                  >
                    {/* Floating Canva-like line actions */}
                    {isActive && (
                      <div className="absolute -top-6 right-0 z-20 flex items-center gap-0.5 rounded-lg border border-violet-200 bg-white p-0.5 shadow-md">
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            void sendChat(
                              `Rewrite this single resume line to be stronger and cleaner without inventing facts: "${line}"`,
                              "inline",
                            );
                          }}
                          title="Rewrite this line with AI"
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold text-violet-700 hover:bg-violet-50"
                        >
                          <Sparkles className="h-3 w-3" /> AI Fix
                        </button>
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            moveLine(i, -1);
                          }}
                          title="Move up"
                          className="rounded p-1 text-slate-600 hover:bg-slate-100"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            moveLine(i, 1);
                          }}
                          title="Move down"
                          className="rounded p-1 text-slate-600 hover:bg-slate-100"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            addLineAfter(i);
                          }}
                          title="Add line below"
                          className="rounded p-1 text-violet-700 hover:bg-violet-50"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            removeLine(i);
                          }}
                          title="Delete line"
                          className="rounded p-1 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    )}

                    <AutoTextarea
                      value={line}
                      onFocus={() => setActiveLineIdx(i)}
                      onBlur={() => {}}
                      onChange={(val) => updateLine(i, val)}
                      placeholder="Click to edit..."
                      className={
                        isFirst
                          ? `mb-1.5 pb-1 font-extrabold tracking-tight ${
                              templateId === "executive"
                                ? "text-center text-2xl"
                                : "text-xl"
                            }`
                          : isHeading
                            ? "mt-3 mb-0.5 font-bold uppercase tracking-wide"
                            : "text-slate-800"
                      }
                      style={{
                        fontWeight: st.bold ? 700 : isFirst || isHeading ? 800 : 400,
                        fontStyle: st.italic ? "italic" : "normal",
                        textDecoration: st.underline ? "underline" : "none",
                        textAlign:
                          st.align ||
                          (isFirst && templateId === "executive" ? "center" : "left"),
                        color:
                          st.color ||
                          (isFirst || isHeading
                            ? isCleanTpl
                              ? "#0f172a"
                              : accentColor
                            : "#1e293b"),
                        borderBottom: isFirst
                          ? isCleanTpl
                            ? "1px solid #cbd5e1"
                            : `2px solid ${accentColor}`
                          : isHeading
                            ? isCleanTpl
                              ? "none"
                              : `1px solid ${
                                  templateId === "professional"
                                    ? "#94a3b8"
                                    : accentColor
                                }`
                            : undefined,
                      }}
                    />
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  const next = [...lines, ""];
                  pushHistory(next);
                  setActiveLineIdx(next.length - 1);
                }}
                className="mt-4 inline-flex items-center gap-1 rounded-md border border-dashed border-slate-300 px-3 py-1 text-[11px] font-medium text-slate-500 hover:border-violet-400 hover:text-violet-700"
              >
                <Plus className="h-3.5 w-3.5" /> Add Line
              </button>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
