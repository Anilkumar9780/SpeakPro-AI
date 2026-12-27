"use client";
import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { API_BASE, apiFetch } from "@/lib/api";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { ArrowLeft, Download } from "lucide-react";
type Question = {
  id: number;
  section: string;
  question: string;
  answer: string;
  criterion?: string;
  feedback: string;
  evidence?: string;
  technical_explanation?: string;
  missing_concepts: string[];
  inaccuracies?: string[];
  suggested_answer: string;
  study?: string[];
  score_estimate: number | null;
};
type ResponseData = {
  interview: {
    target_role: string;
    interview_type: string;
    difficulty: string;
    progress: {
      elapsed_seconds: number;
      core_questions_asked: number;
      total_core_questions: number;
    };
  };
  report: {
    overall_score: number | null;
    rubric: Record<string, number | null>;
    note: string;
    strengths: string[];
    weak_areas: string[];
    recommended_improvements: string[];
    questions: Question[];
    improvement_plan?: { day: number; topic: string; activity: string }[];
  };
};
const tabs = [
  "Overview",
  "Question Breakdown",
  "Technical Feedback",
  "Communication Feedback",
  "Improvement Plan",
];
const box =
  "rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-4";
export default function InterviewResult() {
  const { id } = useParams<{ id: string }>(),
    base = "/api/v1/interviews/" + id;
  const [data, set] = useState<ResponseData>(),
    [tab, go] = useState(0),
    [error, fail] = useState("");
  useEffect(() => {
    apiFetch<ResponseData>(base + "/report")
      .then(set)
      .catch((e) => fail(String(e)));
  }, [base]);
  async function retry(question?: number, similar = false) {
    try {
      const next = await apiFetch<{ id: number }>(
        base +
          "/retry" +
          (question ? "?question=" + question + "&similar=" + similar : ""),
        { method: "POST" },
      );
      location.assign("/ai-interview/device-check?id=" + next.id);
    } catch (e) {
      fail(String(e));
    }
  }
  if (!data)
    return (
      <p className={box + " animate-pulse"} role="status">
        {error || "Preparing your practice assessment…"}
      </p>
    );
  const { interview: i, report: r } = data;
  const measures = Object.entries(r.rubric || {})
    .filter(
      ([key]) =>
        tab === 0 ||
        (tab === 2
          ? [
              "technical_knowledge",
              "problem_solving",
              "role_specific_knowledge",
            ].includes(key)
          : [
              "communication_clarity",
              "vocabulary",
              "english_grammar",
              "answer_structure",
              "explanation_quality",
            ].includes(key)),
    )
    .map(([key, value]) => ({ label: key.replaceAll("_", " "), value }));
  const assessed = measures.filter((m) => m.value != null);
  return (
    <main className="max-w-5xl mx-auto p-5 space-y-6">
      <a className="inline-flex gap-2 text-violet-600" href="/ai-interview">
        <ArrowLeft size={18} />
        Interview Studio
      </a>
      <section className={box}>
        <div className="flex justify-between gap-4 flex-wrap">
          <div>
            <p className="text-sm font-semibold text-violet-600">
              SpeakPro AI · Practice assessment
            </p>
            <h1 className="text-3xl font-bold">{i.target_role}</h1>
            <p>
              {i.interview_type} · {i.difficulty} ·{" "}
              {Math.floor(i.progress.elapsed_seconds / 60)}m{" "}
              {i.progress.elapsed_seconds % 60}s
            </p>
            <p>
              {i.progress.core_questions_asked} of{" "}
              {i.progress.total_core_questions} core questions completed
            </p>
          </div>
          <strong className="text-3xl text-violet-600">
            {r.overall_score == null
              ? "Not assessed"
              : r.overall_score + "/100"}
          </strong>
        </div>
        <p>{r.note}</p>
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <button
            className="bg-violet-600 rounded-xl px-4 py-3 text-white"
            onClick={() => retry()}
          >
            Retry interview
          </button>
          <a
            className="inline-flex gap-2"
            href={API_BASE + base + "/report.pdf"}
          >
            <Download size={16} />
            Download PDF report
          </a>
          <a href="/ai-interview?tab=3">Start another interview</a>
          <a href="/ai-interview?tab=4">Compare previous attempts</a>
        </div>
      </section>
      {error && <p role="alert">{error}</p>}
      <nav className="flex overflow-auto gap-2">
        {tabs.map((t, n) => (
          <button
            className="shrink-0 rounded-lg p-3 aria-pressed:bg-violet-100 aria-pressed:text-violet-800"
            aria-pressed={n === tab}
            key={t}
            onClick={() => go(n)}
          >
            {t}
          </button>
        ))}
      </nav>
      {tab === 0 && (
        <div className="grid sm:grid-cols-2 gap-4">
          {[r.strengths, r.weak_areas?.slice(0, 3)].map((items, n) => (
            <article key={n} className={box}>
              <h2 className="font-semibold">
                {n ? "Top improvements" : "Strengths"}
              </h2>
              {items?.length
                ? items.map((v, j) => <p key={j}>{v}</p>)
                : "Not assessed"}
            </article>
          ))}
        </div>
      )}
      {[0, 2, 3].includes(tab) && (
        <section className={box}>
          <h2 className="font-semibold">Assessed criteria</h2>
          {assessed.length ? (
            <ResponsiveContainer
              width="100%"
              height={Math.max(135, assessed.length * 36)}
            >
              <BarChart layout="vertical" data={assessed}>
                <XAxis type="number" domain={[0, 100]} />
                <YAxis
                  width={145}
                  type="category"
                  dataKey="label"
                  fontSize={12}
                />
                <Tooltip />
                <Bar dataKey="value" fill="#8054de" radius={5} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p>Not assessed</p>
          )}
          {measures.map((m) => (
            <p className="capitalize" key={m.label}>
              {m.label} · {m.value ?? "Not assessed"}
            </p>
          ))}
          {tab === 3 && (
            <p>
              Pronunciation · Not assessed. Transcript feedback cannot establish
              pronunciation.
            </p>
          )}
        </section>
      )}
      {tab === 1 &&
        r.questions.map((q, n) => (
          <details className={box} key={q.id}>
            <summary className="cursor-pointer font-semibold">
              {n + 1}. {q.question} · {q.score_estimate ?? "Not assessed"}
            </summary>
            {Object.entries({
              "Your answer": q.answer || "No answer recorded",
              "Answer evidence": q.evidence,
              Review: q.feedback,
              "Correct concepts": q.technical_explanation,
              "Missing concepts": q.missing_concepts?.join(", "),
              "Potential inaccuracies": q.inaccuracies?.join(", "),
              "Example response for practice": q.suggested_answer,
              "Practice next": q.study?.join(", "),
            }).map(([label, v]) => (
              <p key={label}>
                <strong className="block">{label}</strong>
                {v || "Not assessed"}
              </p>
            ))}
            <div className="flex gap-4 text-violet-600">
              <button onClick={() => retry(q.id)}>Retry this question</button>
              <button onClick={() => retry(q.id, true)}>
                Practice similar questions
              </button>
            </div>
          </details>
        ))}
      {tab === 4 && (
        <section className={box}>
          <h2 className="font-semibold">Seven-day practice plan</h2>
          {r.recommended_improvements?.map((v, j) => <p key={j}>{v}</p>)}
          {r.improvement_plan?.length
            ? r.improvement_plan.map((d) => (
                <article key={d.day}>
                  <strong>
                    Day {d.day} · {d.topic}
                  </strong>
                  <p>{d.activity}</p>
                </article>
              ))
            : "No supported practice gaps available for a schedule."}
        </section>
      )}
    </main>
  );
}
