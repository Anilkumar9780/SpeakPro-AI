"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Code2,
  Loader2,
  Lock,
  Send,
  Sparkles,
  Trophy,
} from "lucide-react";
import { API_BASE, backendFetch } from "@/lib/api";

type CodingQuestion = {
  index: number;
  title: string;
  difficulty: string;
  topic: string;
  description: string;
  starter_code: string;
};

type CodingSubmission = {
  question_index: number;
  title: string;
  language: string;
  code: string;
  scores: {
    overall: number;
    correctness: number;
    logic: number;
    code_quality: number;
    efficiency: number;
    problem_solving: number;
    feedback: string;
  };
  execution?: { executed?: boolean; stdout?: string; stderr?: string };
};

type CodingSessionState = {
  questions: CodingQuestion[];
  current_index: number;
  drafts: Record<string, { code: string; language: string }>;
  submissions: Record<string, CodingSubmission>;
  final_assessment?: {
    overall_score: number;
    scores: Record<string, number>;
    questions_completed: number;
    strengths: string[];
    improvements: string[];
    summary: string;
  } | null;
};

/** Minimal, zero-dependency syntax highlighter for JS/TS/Python/Java. */
function highlightCode(code: string): string {
  const esc = code
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

  const tokenRe =
    /(\/\/.*$|#.*$|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b(?:function|const|let|var|return|class|new|async|await|if|else|for|while|try|catch|finally|def|import|from|pass|True|False|None|true|false|null|this|self|public|private|static|void)\b|\b\d+(?:\.\d+)?\b)/gm;

  return esc.replace(tokenRe, (m) => {
    if (m.startsWith("//") || m.startsWith("#")) {
      return `<span class="text-slate-500 italic">${m}</span>`;
    }
    if (m.startsWith('"') || m.startsWith("'") || m.startsWith("`")) {
      return `<span class="text-emerald-300">${m}</span>`;
    }
    if (/^\d/.test(m)) {
      return `<span class="text-amber-300">${m}</span>`;
    }
    return `<span class="text-violet-300 font-semibold">${m}</span>`;
  });
}

export function CodingModePanel({
  interviewId,
  onClose,
  onProgress,
}: {
  interviewId: string;
  onClose: () => void;
  onProgress?: (submittedCount: number) => void;
}) {
  const [session, setSession] = useState<CodingSessionState | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [language, setLanguage] = useState("javascript");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const storageKey = `speakpro_coding_drafts_${interviewId}`;

  // Load or initialize the 4 fixed questions EXACTLY ONCE
  useEffect(() => {
    let alive = true;
    setLoading(true);
    backendFetch(
      `${API_BASE}/api/v1/interviews/${interviewId}/coding/session/init?language=javascript`,
      { method: "POST" },
    )
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data: CodingSessionState = await res.json();
        if (!alive) return;
        setSession(data);
        onProgress?.(Object.keys(data.submissions || {}).length);
        const startIdx = Math.min(3, data.current_index || 0);
        setActiveIdx(startIdx);
        // Restore local draft -> backend draft -> submitted code -> starter code
        let localDrafts: Record<string, { code: string; language: string }> = {};
        try {
          localDrafts = JSON.parse(localStorage.getItem(storageKey) || "{}");
        } catch {
          localDrafts = {};
        }
        const key = String(startIdx);
        const savedCode =
          localDrafts[key]?.code ??
          data.drafts?.[key]?.code ??
          data.submissions?.[key]?.code ??
          data.questions[startIdx]?.starter_code ??
          "";
        const savedLang =
          localDrafts[key]?.language ??
          data.drafts?.[key]?.language ??
          data.submissions?.[key]?.language ??
          "javascript";
        setCode(savedCode);
        setLanguage(savedLang);
      })
      .catch((e) => setError(String(e)))
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [interviewId]);

  const switchQuestion = (idx: number) => {
    if (!session) return;
    setActiveIdx(idx);
    let localDrafts: Record<string, { code: string; language: string }> = {};
    try {
      localDrafts = JSON.parse(localStorage.getItem(storageKey) || "{}");
    } catch {
      localDrafts = {};
    }
    const key = String(idx);
    setCode(
      localDrafts[key]?.code ??
        session.drafts?.[key]?.code ??
        session.submissions?.[key]?.code ??
        session.questions[idx]?.starter_code ??
        "",
    );
    setLanguage(
      localDrafts[key]?.language ??
        session.drafts?.[key]?.language ??
        session.submissions?.[key]?.language ??
        "javascript",
    );
  };

  const handleCodeChange = (val: string) => {
    setCode(val);
    try {
      const existing = JSON.parse(localStorage.getItem(storageKey) || "{}");
      existing[String(activeIdx)] = { code: val, language };
      localStorage.setItem(storageKey, JSON.stringify(existing));
    } catch {
      // ignore storage quota errors
    }
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      void backendFetch(
        `${API_BASE}/api/v1/interviews/${interviewId}/coding/session/draft`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            question_index: activeIdx,
            code: val,
            language,
          }),
        },
      ).catch(() => {});
    }, 600);
  };

  const submitAnswer = async () => {
    if (!session || submitting || !code.trim()) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await backendFetch(
        `${API_BASE}/api/v1/interviews/${interviewId}/coding/session/submit`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            question_index: activeIdx,
            code,
            language,
          }),
        },
      );
      if (!res.ok) throw new Error(`Submit failed (HTTP ${res.status})`);
      const updated: CodingSessionState = await res.json();
      setSession(updated);
      onProgress?.(Object.keys(updated.submissions || {}).length);

      // Advance to the next unanswered question only after explicit submission
      if (!updated.final_assessment && activeIdx < 3) {
        const nextIdx = activeIdx + 1;
        setActiveIdx(nextIdx);
        setCode(
          updated.drafts?.[String(nextIdx)]?.code ??
            updated.questions[nextIdx]?.starter_code ??
            "",
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not submit answer.");
    } finally {
      setSubmitting(false);
    }
  };

  const highlighted = useMemo(() => highlightCode(code), [code]);
  const lineCount = Math.max(1, code.split("\n").length);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center gap-2 text-sm text-slate-300">
        <Loader2 className="h-5 w-5 animate-spin text-violet-400" />
        Preparing your 4 fixed coding questions…
      </div>
    );
  }

  if (!session) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-sm text-rose-300">
        <p>{error || "Could not load Coding Mode."}</p>
        <button
          onClick={onClose}
          className="rounded-xl border border-white/15 px-4 py-2 text-xs text-white"
        >
          Back to Interview
        </button>
      </div>
    );
  }

  const submittedCount = Object.keys(session.submissions || {}).length;
  const currentQ = session.questions[activeIdx];
  const currentSub = session.submissions?.[String(activeIdx)];
  const showAssessment = Boolean(session.final_assessment) && activeIdx === 4;

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      {/* Header & 4-Question Stepper */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
        <div className="flex items-center gap-2">
          <div className="grid h-8 w-8 place-items-center rounded-lg bg-violet-600/25 text-violet-300">
            <Code2 className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-white">
              Coding Mode • 4 Technical Questions
            </h2>
            <p className="flex items-center gap-1 text-[10px] text-emerald-300">
              <Lock className="h-2.5 w-2.5" /> Questions are fixed &amp; saved — your code is auto-preserved
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {session.questions.map((q) => {
            const done = Boolean(session.submissions?.[String(q.index)]);
            const unlocked =
              q.index === 0 ||
              done ||
              Boolean(session.submissions?.[String(q.index - 1)]);
            const active = activeIdx === q.index && !showAssessment;
            return (
              <button
                key={q.index}
                type="button"
                disabled={!unlocked}
                title={
                  unlocked
                    ? `Open Question ${q.index + 1}`
                    : `Submit Question ${q.index} first to unlock`
                }
                onClick={() => switchQuestion(q.index)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-35 disabled:cursor-not-allowed ${
                  active
                    ? "border-violet-400 bg-violet-600 text-white"
                    : done
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                      : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
                }`}
              >
                Q{q.index + 1} {done ? "✓" : unlocked ? "" : "🔒"}
              </button>
            );
          })}
          {session.final_assessment && (
            <button
              type="button"
              onClick={() => setActiveIdx(4)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                activeIdx === 4
                  ? "border-emerald-400 bg-emerald-600 text-white"
                  : "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
              }`}
            >
              Assessment
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="ml-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-white/10"
          >
            Back to Voice
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-300">
          {error}
        </div>
      )}

      {/* FINAL CODING ASSESSMENT (after all 4 submitted) */}
      {session.final_assessment && (activeIdx === 4 || (submittedCount === 4 && !currentQ)) ? (
        <div className="flex-1 overflow-auto rounded-2xl border border-emerald-500/25 bg-[#0b1026] p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="grid h-12 w-12 place-items-center rounded-full bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/35">
                <Trophy className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-white">
                  Final Coding Assessment
                </h3>
                <p className="text-xs text-slate-300">
                  {session.final_assessment.summary}
                </p>
              </div>
            </div>
            <div className="rounded-2xl bg-emerald-500/15 px-5 py-2 text-center ring-1 ring-emerald-400/30">
              <div className="text-[10px] text-emerald-200">Overall</div>
              <div className="text-2xl font-extrabold text-emerald-300">
                {session.final_assessment.overall_score}%
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {Object.entries(session.final_assessment.scores).map(([k, v]) => (
              <div
                key={k}
                className="rounded-xl border border-white/10 bg-[#121738] p-3 text-center"
              >
                <div className="text-[10px] capitalize text-slate-400">
                  {k.replace("_", " ")}
                </div>
                <div className="mt-1 text-xl font-extrabold text-white">
                  {v}%
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-2.5">
            {Object.values(session.submissions).map((sub) => (
              <div
                key={sub.question_index}
                className="rounded-xl border border-white/10 bg-[#121738]/80 p-3.5 text-xs space-y-1"
              >
                <div className="flex items-center justify-between font-bold text-white">
                  <span>
                    Q{sub.question_index + 1}. {sub.title}
                  </span>
                  <span className="text-emerald-300">
                    {sub.scores.overall}%
                  </span>
                </div>
                <p className="text-slate-300">{sub.scores.feedback}</p>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <>
          {/* Fixed Question Statement */}
          <div className="rounded-xl border border-violet-500/20 bg-[#0d122c]/90 p-3.5 text-xs space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-white">
                Question {activeIdx + 1} of 4 — {currentQ?.title}
              </span>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] font-semibold text-violet-200">
                  {currentQ?.difficulty}
                </span>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="rounded-md border border-white/15 bg-[#0b0f26] px-2 py-0.5 text-[11px] text-white outline-none"
                >
                  <option value="javascript">JavaScript</option>
                  <option value="typescript">TypeScript</option>
                  <option value="python">Python</option>
                  <option value="java">Java</option>
                </select>
              </div>
            </div>
            <p className="leading-relaxed text-slate-300">
              {currentQ?.description}
            </p>
          </div>

          {/* Syntax-Highlighted Integrated Code Editor */}
          <div className="relative flex min-h-[210px] flex-1 overflow-auto rounded-xl border border-violet-500/25 bg-[#060a1b] font-mono text-xs leading-6">
            {/* Line numbers */}
            <div
              aria-hidden
              className="select-none border-r border-white/10 bg-[#090e24] px-3 py-3 text-right text-slate-600"
            >
              {Array.from({ length: lineCount }, (_, i) => (
                <div key={i}>{i + 1}</div>
              ))}
            </div>

            <div className="relative min-h-full flex-1">
              <pre
                aria-hidden
                className="pointer-events-none m-0 whitespace-pre p-3 text-slate-200"
                dangerouslySetInnerHTML={{ __html: highlighted + "\n" }}
              />
              <textarea
                value={code}
                onChange={(e) => handleCodeChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Tab") {
                    e.preventDefault();
                    const el = e.currentTarget;
                    const start = el.selectionStart;
                    const end = el.selectionEnd;
                    handleCodeChange(
                      `${code.slice(0, start)}  ${code.slice(end)}`,
                    );
                    requestAnimationFrame(() => {
                      el.selectionStart = el.selectionEnd = start + 2;
                    });
                  }
                }}
                spellCheck={false}
                placeholder="// Write your solution here..."
                className="absolute inset-0 h-full w-full resize-none whitespace-pre bg-transparent p-3 text-transparent caret-emerald-300 outline-none"
              />
            </div>
          </div>

          {/* Submitted Evaluation Feedback */}
          {currentSub && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs space-y-1">
              <div className="flex items-center justify-between font-bold text-emerald-300">
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Evaluated
                </span>
                <span>Score: {currentSub.scores.overall}%</span>
              </div>
              <p className="text-slate-200">{currentSub.scores.feedback}</p>
            </div>
          )}

          {/* Submit Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <span className="text-[11px] text-slate-400">
              {submittedCount} / 4 submitted • AI evaluates only when you click Submit Answer
            </span>
            <div className="flex items-center gap-2">
              {session.final_assessment && (
                <button
                  type="button"
                  onClick={() => setActiveIdx(4)}
                  className="inline-flex items-center gap-1 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
                >
                  <Sparkles className="h-3.5 w-3.5" /> View Final Assessment
                </button>
              )}
              <button
                type="button"
                disabled={submitting || !code.trim()}
                onClick={() => void submitAnswer()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 px-5 py-2 text-xs font-semibold text-white shadow-[0_0_18px_rgba(16,185,129,0.4)] hover:brightness-110 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {submitting
                  ? "Evaluating…"
                  : currentSub
                    ? "Re-submit Answer"
                    : "Submit Answer"}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
