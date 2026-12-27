"use client";
import { useState, useEffect } from "react";
import { backendFetch, apiFetch, API_BASE } from "@/lib/api";
import { UploadCloud, ArrowUpRight, FileText, Trash2 } from "lucide-react";
import {
  LineChart,
  Line,
  Tooltip,
  Legend,
  XAxis,
  YAxis,
  ResponsiveContainer,
} from "recharts";
import { motion } from "framer-motion";

const tabs = [
  "Overview",
  "Resume Analyzer",
  "ATS Checker",
  "Mock Interview",
  "Interview History",
];
const btn =
  "rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50";
const card =
  "rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4 min-w-0";
const field =
  "w-full border border-slate-300 dark:border-slate-600 bg-transparent rounded-xl px-3 py-2";
const base = "/api/v1/resumes";
type Attempt = {
  id: number;
  role: string;
  date: string;
  type: string;
  level: string;
  seconds: number;
  score: number | null;
  weak: string[];
  strong: string[];
  practice: string[];
  missed: string[];
  rubric: Record<string, number | null>;
};
type Version = { id: number; name: string; score: number | null };
function Score({ label, value }: { label: string; value?: number | null }) {
  return (
    <div className={card}>
      <div className="text-sm">{label}</div>
      <div
        className="rounded-full p-2 h-24 w-24"
        style={{
          background: "conic-gradient(#8054e8 " + (value ?? 0) + "%,#ddd6fe 0)",
        }}
      >
        <strong className="grid place-items-center h-full rounded-full bg-white dark:bg-slate-900 text-2xl">
          {value ?? "N/A"}
        </strong>
      </div>

      <small>{value == null ? "Awaiting results" : "Out of 100"}</small>
    </div>
  );
}
export default function Studio() {
  const [tab, go] = useState(0),
    [versions, setVersions] = useState<Version[]>([]),
    [runs, setRuns] = useState<Attempt[]>([]),
    [id, select] = useState(0),
    [error, fail] = useState(""),
    [upload, setUpload] = useState<number | null>(null);
  const [filter, group] = useState("");
  const attempts = runs.filter(
    (r) => !filter || filter === r.type + " / " + r.level,
  );
  const series = attempts.map((r) => ({
    ...r,
    technical: r.rubric?.technical_knowledge,
    communication: r.rubric?.communication_clarity,
  }));
  const concepts = attempts.flatMap((r) => [...r.missed, ...r.weak]);
  const recurring = Array.from(
    new Set(concepts.filter((c, i) => concepts.indexOf(c) !== i)),
  );
  async function retry(id: number, weak = false) {
    try {
      const r = await apiFetch<{ id: number }>(
        "/api/v1/interviews/" + id + "/retry?weak=" + weak,
        { method: "POST" },
      );
      location.assign("/ai-interview/device-check?id=" + r.id);
    } catch (e) {
      fail(String(e));
    }
  }
  const current = versions.find((v) => v.id === id),
    latest = runs.at(-1),
    scores = runs.flatMap((r) => (r.score == null ? [] : [r.score]));
  async function refresh(next?: number) {
    try {
      const [v, a] = await Promise.all([
        apiFetch<Version[]>(base),
        apiFetch<Attempt[]>("/api/v1/interviews/analytics"),
      ]);
      setVersions(v);
      setRuns(a);
      select(next ?? v[0]?.id ?? 0);
    } catch (e) {
      fail(String(e));
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  function send(file?: File) {
    if (!file || upload != null) return;
    fail("");
    if (!/\.(docx|pdf)$/i.test(file.name) || !file.size || file.size > 10485760)
      return fail("Choose a non-empty PDF or DOCX up to 10 MB.");
    const xhr = new XMLHttpRequest(),
      form = new FormData();
    form.append("file", file);
    xhr.open("POST", API_BASE + base + "/upload");
    xhr.withCredentials = true;
    xhr.responseType = "json";
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) setUpload(Math.round((e.loaded / e.total) * 100));
    };
    setUpload(0);
    xhr.onloadend = () => {
      setUpload(null);
      if (!xhr.response?.id)
        return fail(
          xhr.response?.detail || "Upload failed. Check your connection.",
        );
      void refresh(xhr.response.id);
      go(1);
    };
    xhr.send(form);
  }
  return (
    <main className="mx-auto max-w-7xl p-4 md:p-8 space-y-6 text-slate-800 dark:text-slate-100">
      <header className="rounded-3xl bg-gradient-to-br from-violet-950 via-purple-900 to-indigo-700 text-white p-7 space-y-4">
        <p className="text-xs tracking-widest uppercase text-violet-200">
          SpeakPro AI / Career preparation
        </p>
        <h1 className="text-3xl font-bold">AI Interview Studio</h1>
        <p>Review your resume, prepare for a role and track your progress.</p>
        <div className="flex flex-wrap gap-2">
          {[
            "Upload Resume",
            "Check ATS Score",
            "Start AI Interview",
            "View Previous Reports",
          ].map((a, i) => (
            <button
              className="rounded-xl bg-white/15 hover:bg-white/25 px-3 py-2 text-sm flex gap-2"
              key={a}
              onClick={() => go(i + 1)}
            >
              {a}
              <ArrowUpRight size={16} />
            </button>
          ))}
        </div>
      </header>
      <nav aria-label="Studio" className="flex gap-2 overflow-auto">
        {tabs.map((t, i) => (
          <button
            key={t}
            aria-pressed={tab === i}
            className={
              "shrink-0 " +
              (tab === i
                ? btn
                : "rounded-xl px-4 py-2 text-sm hover:bg-violet-500/10")
            }
            onClick={() => go(i)}
          >
            {t}
          </button>
        ))}
      </nav>
      {error && (
        <div role="alert" className="text-red-600">
          {error}
        </div>
      )}
      {tab === 0 && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Score label="Estimated ATS compatibility" value={current?.score} />
            <Score label="Latest interview" value={latest?.score} />
            <Score
              label="Average performance"
              value={
                scores.length
                  ? Math.round(
                    scores.reduce((a, b) => a + b, 0) / scores.length,
                  )
                  : null
              }
            />
            <div className={card}>
              Completed interviews
              <h2 className="text-3xl font-bold">{runs.length}</h2>
              <p>
                {Math.round(runs.reduce((a, r) => a + r.seconds, 0) / 60)} min
                of practice
              </p>
            </div>
          </div>
          <div className="grid md:grid-cols-3 gap-4">
            {Object.entries({
              "Strongest skills": latest?.strong,
              "Weakest skills": latest?.weak,
              "Recommended practice": latest?.practice,
            }).map(([title, items]) => (
              <section key={title} className={card}>
                <h2 className="font-bold">{title}</h2>
                {items?.length
                  ? items.map((s, i) => <p key={i}>{s}</p>)
                  : "Complete a scored interview for feedback."}
              </section>
            ))}
          </div>
        </>
      )}
      {tab > 0 && tab < 4 && (
        <section className={card}>
          {tab !== 3 && (
            <label
              className="block relative rounded-xl border-2 border-dashed border-violet-400 p-7 text-center focus-within:ring"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                send(e.dataTransfer.files[0]);
              }}
            >
              <UploadCloud className="mx-auto text-violet-500 mb-3" />
              {current
                ? "Replace with a new version"
                : "Upload or drop a resume"}{" "}
              · PDF or DOCX up to 10 MB
              <input
                type="file"
                className="absolute inset-0 w-full opacity-0 cursor-pointer"
                accept=".pdf,.docx"
                onChange={(e) => {
                  send(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
          )}
          {upload != null && (
            <p>
              Uploading document <progress value={upload} max={100} /> {upload}%
            </p>
          )}
          <div className="flex items-center gap-3">
            <FileText />
            <select
              aria-label="Resume version"
              className={field}
              value={id}
              onChange={(e) => select(+e.target.value)}
            >
              <option value={0}>No resume selected</option>
              {versions.map((v) => (
                <option key={v.id} value={v.id}>
                  #{v.id} · {v.name}
                </option>
              ))}
            </select>
            {id > 0 && (
              <button
                aria-label="Delete version"
                onClick={async () => {
                  if (
                    confirm(
                      "Permanently delete this version? Other versions and interview reports remain.",
                    )
                  )
                    try {
                      await apiFetch(base + "/" + id, { method: "DELETE" });
                      await refresh();
                    } catch (e) {
                      fail(String(e));
                    }
                }}
              >
                <Trash2 />
              </button>
            )}
          </div>
        </section>
      )}
      {tab > 0 && tab < 4 && (
        <Workspace
          versionsName={current?.name}
          key={id}
          id={id}
          tab={tab}
          go={go}
          refresh={refresh}
        />
      )}
      {(tab === 0 || tab === 4) && (
        <section className={card}>
          <h2 className="font-semibold">
            {tab === 0 ? "Recent interviews" : "Interview History"}
          </h2>
          {tab === 4 && (
            <a className="underline" href="/ai-interview/history">
              Manage interviews and resume unfinished sessions
            </a>
          )}
          {!runs.length && (
            <p>Start a practice interview to build your history.</p>
          )}
          {runs.length > 0 && (
            <>
              <label>
                Compare attempts
                <select
                  className={field}
                  value={filter}
                  onChange={(e) => group(e.target.value)}
                >
                  <option value="">All types and levels</option>
                  {Array.from(
                    new Set(runs.map((r) => r.type + " / " + r.level)),
                  ).map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
              <p>
                Recurring mistakes and missed concepts ·{" "}
                {recurring.join(", ") || "No recurring evidence yet"}
              </p>
              <button className={btn} onClick={() => go(3)}>
                Generate a new interview
              </button>
            </>
          )}
          {attempts.length > 1 && (
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={series}>
                <XAxis dataKey="id" />
                <YAxis domain={[0, 100]} />
                <Tooltip />
                <Legend />
                <Line dataKey="score" stroke="#8751de" strokeWidth={3} />
                <Line dataKey="technical" stroke="#0d9488" />
                <Line dataKey="communication" stroke="#e68a21" />
              </LineChart>
            </ResponsiveContainer>
          )}
          {attempts
            .slice(tab === 0 ? -4 : 0)
            .reverse()
            .map((r) => (
              <article key={r.id}>
                <a
                  key={r.id}
                  href={"/ai-interview/result/" + r.id}
                  className="block border-t py-3"
                >
                  {r.role} · {r.type} · {r.level} · {r.date.slice(0, 10)} ·{" "}
                  {r.score ?? "Unavailable"} View
                </a>
                <div className="flex gap-4 text-sm">
                  <button onClick={() => retry(r.id)}>
                    Retry same interview
                  </button>
                  {r.weak.length > 0 && (
                    <button onClick={() => retry(r.id, true)}>
                      Practice weak topics
                    </button>
                  )}
                  <a
                    href={
                      API_BASE + "/api/v1/interviews/" + r.id + "/report.pdf"
                    }
                  >
                    Download PDF
                  </a>
                </div>
              </article>
            ))}
        </section>
      )}
    </main>
  );
}

type Job = {
  role: string;
  description: string;
  industry: string;
  level: string;
  required: string;
};
const blank: Job = {
  role: "",
  description: "",
  industry: "",
  level: "",
  required: "",
};
type Check = { label: string; points: number; weight: number };
type Report = {
  score: number | null;
  breakdown: Check[];
  [key: string]: unknown;
};
type Analysis = {
  step: number;
  ai_available: boolean;
  text: string;
  profile: Record<string, string | string[] | number | boolean | null>;
  confirmed: boolean;
  job: Job;
  ats: Report;
  match: Report;
  feedback: string[];
  explanation: string;
  suggestions: { original: string; suggested: string; reason: string }[];
  history: { stage: string; time: string }[];
  plan: { sections: { name: string; focus: string }[] };
};
function Details({ data, keys }: { data: Report; keys: string[] }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Score
        label={
          keys.includes("passed")
            ? "Estimated ATS compatibility"
            : "Job Match Score"
        }
        value={data.score}
      />
      <div className="space-y-3">
        {data.breakdown.map((c) => (
          <div key={c.label}>
            {c.label} · {c.points}/{c.weight}
            <div className="bg-violet-100 rounded">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: (100 * c.points) / (c.weight || 1) + "%" }}
                className="h-2 rounded bg-violet-500"
              />
            </div>
          </div>
        ))}
      </div>
      {keys.map((key) => (
        <div key={key}>
          <h3
            className={
              "font-semibold capitalize " +
              (key === "critical"
                ? "text-red-600"
                : key === "passed" || key === "matched"
                  ? "text-emerald-600"
                  : key === "warnings"
                    ? "text-amber-600"
                    : "text-blue-600")
            }
          >
            {key === "missing" ? "Missing resume evidence" : key}
          </h3>
          {(data[key] as string[] | undefined)?.map((s, i) => (
            <p key={i} className="my-1 text-sm">
              {s}
            </p>
          ))}
        </div>
      ))}
    </div>
  );
}
function Workspace({
  id,
  tab,
  go,
  refresh,
  versionsName,
}: {
  versionsName?: string;
  id: number;
  tab: number;
  go: (n: number) => void;
  refresh: (id: number) => Promise<void>;
}) {
  const url = base + "/" + id;
  const [doc, set] = useState<Analysis>(),
    [job, target] = useState<Job>(blank),
    [status, stage] = useState(""),
    [controller, busy] = useState<AbortController>(),
    [error, fail] = useState(""),
    [edits, change] = useState<string[]>([]),
    [kind, type] = useState("Technical"),
    [level, difficulty] = useState("Intermediate"),
    [minutes, duration] = useState(30),
    [name, candidate] = useState("");
  const draft = edits.at(-1) ?? doc?.text ?? "";
  function apply(d: Analysis) {
    set(d);
    target({ ...blank, ...d.job });
    candidate(String(d.profile?.full_name || ""));
  }
  useEffect(() => {
    if (!id) return;
    let alive = true;
    const ctrl = new AbortController();
    apiFetch<Analysis>(url)
      .then((d) => {
        if (alive) {
          apply(d);
          if (!d.step) void analyze(blank, ctrl);
        }
      })
      .catch((e) => fail(String(e)));
    return () => {
      alive = false;
      ctrl.abort();
    };
  }, [id]);
  async function analyze(data = job, ctrl = new AbortController()) {
    busy(ctrl);
    fail("");
    stage("Starting analysis");
    try {
      const r = await backendFetch(API_BASE + url + "/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        signal: ctrl.signal,
      });
      if (!r.ok || !r.body) throw Error("Analysis failed (" + r.status + ")");
      const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "",
        completed = false;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += value;
        const blocks = buffer.split("\n\n");
        buffer = blocks.pop() ?? "";
        for (const b of blocks) {
          const msg = JSON.parse(b.slice(6));
          if (msg.error) throw Error(msg.error);
          completed = !!msg.done;
          stage(msg.stage);
        }
      }
      if (!completed)
        throw Error("Analysis stream ended early. Retry to continue.");
      apply(await apiFetch<Analysis>(url));
      await refresh(id);
    } catch (e) {
      fail(
        ctrl.signal.aborted
          ? "Cancelled. Retry resumes saved stages."
          : String(e),
      );
      stage("");
    } finally {
      busy(undefined);
    }
  }
  async function act(fn: () => Promise<void>) {
    fail("");
    try {
      await fn();
    } catch (e) {
      fail(String(e));
    }
  }
  async function download(fmt: string) {
    const r = await backendFetch(API_BASE + url + "/export?format=" + fmt, {
      method: "POST",
    });
    if (!r.ok) throw Error("Export failed");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(await r.blob());
    a.download =
      fmt === "original"
        ? "original." + String(versionsName).split(".").pop()
        : "resume." + fmt;
    a.click();
    URL.revokeObjectURL(a.href);
  }
  async function start() {
    const result = await apiFetch<{ id: number }>(
      "/api/v1/interviews/generate",
      {
        method: "POST",
        body: JSON.stringify({
          resume_id: id || null,
          job,
          interview_type: kind + " Interview",
          difficulty: level,
          duration_minutes: minutes,
          name,
        }),
      },
    );
    location.assign("/ai-interview/device-check?id=" + result.id);
  }
  return (
    <div className="space-y-5">
      {doc?.step === 8 && !doc.ai_available && !controller && (
        <button className={btn} onClick={() => analyze()}>
          Retry local AI feedback
        </button>
      )}
      {status && (
        <div role="status" className={card}>
          {status}{" "}
          {controller && (
            <>
              <progress />
              <button className={btn} onClick={() => controller.abort()}>
                Cancel analysis
              </button>
            </>
          )}
        </div>
      )}
      {error && (
        <div role="alert" className={card}>
          {error}{" "}
          {id > 0 && (
            <button className={btn} onClick={() => analyze()}>
              Retry analysis
            </button>
          )}
        </div>
      )}
      {!controller && id > 0 && doc && (doc.step ?? 0) < 8 && (
        <button className={btn} onClick={() => analyze()}>
          Resume analysis
        </button>
      )}
      {tab === 2 && doc?.ats && (
        <section className={card}>
          <h2 className="font-bold">
            Parsing confidence · {String(doc.ats.confidence)}
          </h2>
          <Details
            data={doc.ats}
            keys={["passed", "warnings", "critical", "recommendations"]}
          />
          <details>
            <summary>
              Local AI commentary · verify against the checks above
            </summary>
            <p>{doc.explanation}</p>
          </details>
          <p className="text-sm">
            This is an estimated compatibility assessment. Different applicant
            tracking systems may parse and evaluate resumes differently.
          </p>
          <details>
            <summary>See how an ATS may read your resume.</summary>
            <pre className="whitespace-pre-wrap break-words">{doc.text}</pre>
          </details>
        </section>
      )}
      {tab === 1 && doc?.profile && (
        <section className={card}>
          <h2 className="font-bold">Review extracted information</h2>
          <p>
            Correct any errors before confirming. Use one line per list item.
            Blank fields mean no evidence was found.
          </p>
          <div className="grid md:grid-cols-2 gap-3">
            {Object.entries(doc.profile).map(([k, v]) => (
              <label key={k} className="capitalize text-sm">
                {k.replaceAll("_", " ")}
                {typeof v === "boolean" ? (
                  <strong>{v ? " detected" : " not detected"}</strong>
                ) : (
                  <textarea
                    className={field}
                    rows={Array.isArray(v) ? 3 : 1}
                    value={Array.isArray(v) ? v.join("\n") : (v ?? "")}
                    onChange={(e) => {
                      const s = e.target.value;
                      set({
                        ...doc,
                        confirmed: false,
                        profile: {
                          ...doc.profile,
                          [k]: Array.isArray(v) ? s.split("\n") : s,
                        },
                      });
                    }}
                  />
                )}
              </label>
            ))}
          </div>
          <button
            className={btn}
            onClick={() =>
              act(async () => {
                const p = doc.profile;
                apply(
                  await apiFetch<Analysis>(url, {
                    method: "PATCH",
                    body: JSON.stringify({
                      ...p,
                      years_experience:
                        p.years_experience === "" ? null : p.years_experience,
                    }),
                  }),
                );
              })
            }
          >
            {doc.confirmed ? "Confirmed" : "Confirm information"}
          </button>
          <details>
            <summary>Analysis history</summary>
            {doc.history.map((h, i) => (
              <p key={i}>
                {h.stage} · {new Date(h.time).toLocaleString()}
              </p>
            ))}
          </details>
        </section>
      )}
      {(tab === 3 || id > 0) && (
        <section className={card}>
          <h2 className="font-bold">Target role</h2>
          <div className="grid md:grid-cols-2 gap-3">
            {(Object.keys(blank) as (keyof Job)[]).map((k) => (
              <label
                key={k}
                className={k === "description" ? "md:col-span-2" : ""}
              >
                {
                  {
                    role: "Job title",
                    description: "Job description",
                    industry: "Industry",
                    level: "Experience level",
                    required: "Required skills, comma separated",
                  }[k]
                }
                <textarea
                  rows={k === "description" ? 7 : 1}
                  className={field}
                  value={job[k]}
                  onChange={(e) => target({ ...job, [k]: e.target.value })}
                />
              </label>
            ))}
          </div>
          {id > 0 && (
            <button
              className={btn}
              disabled={!!controller}
              onClick={() => analyze()}
            >
              Analyze against role
            </button>
          )}
          {doc?.match && (
            <>
              <p>
                Results for the last analyzed requirements. Run analysis after
                editing.
              </p>
              <Details
                data={doc.match}
                keys={[
                  "matched",
                  "partial",
                  "missing",
                  "additional",
                  "clarify",
                ]}
              />
              <p>
                Full matches earn one point and partial matches earn half. Only
                supplied categories count. Missing evidence does not mean you
                lack the skill.
              </p>
            </>
          )}
          {doc?.plan && (
            <details>
              <summary>Interview preview</summary>
              {doc.plan.sections.map((s) => (
                <p key={s.name}>{s.focus}</p>
              ))}
            </details>
          )}
          {tab !== 3 && (
            <button className={btn} onClick={() => go(3)}>
              Start AI Interview
            </button>
          )}
        </section>
      )}
      {tab === 3 && (
        <section className={card}>
          <h2 className="font-bold">Set up practice</h2>
          <label>
            Your name
            <input
              className={field}
              value={name}
              onChange={(e) => candidate(e.target.value)}
            />
          </label>
          <div className="grid md:grid-cols-3 gap-4">
            <select
              aria-label="Interview type"
              value={kind}
              onChange={(e) => type(e.target.value)}
              className={field}
            >
              {[
                "HR",
                "Technical",
                "Behavioral",
                "Full Stack",
                "Frontend",
                "Backend",
                "DevOps",
                "System Design",
                "AI Engineer",
                "Custom",
              ].map((s) => (
                <option key={s} value={s}>
                  {s} Interview
                </option>
              ))}
            </select>
            <select
              aria-label="Difficulty"
              className={field}
              value={level}
              onChange={(e) => difficulty(e.target.value)}
            >
              {["Beginner", "Junior", "Intermediate", "Senior", "Lead"].map(
                (s) => (
                  <option key={s}>{s}</option>
                ),
              )}
            </select>
            <select
              aria-label="Duration"
              className={field}
              value={minutes}
              onChange={(e) => duration(+e.target.value)}
            >
              {[10, 15, 30, 45, 60].map((n) => (
                <option key={n} value={n}>
                  {n} minutes
                </option>
              ))}
            </select>
          </div>
          {id > 0 && !doc?.confirmed ? (
            <button className={btn} onClick={() => go(1)}>
              Review and confirm resume first
            </button>
          ) : (
            <button
              className={btn}
              disabled={!name.trim() || !job.role.trim()}
              onClick={() => act(start)}
            >
              Continue to device check
            </button>
          )}{" "}
          <a href="/ai-interview/setup">Advanced setup</a>
        </section>
      )}
      {tab === 1 && doc?.text && (
        <section className={card}>
          <h2 className="font-bold">Resume improvements</h2>
          <p>Local AI commentary · {doc.explanation}</p>
          {doc.feedback?.map((s, i) => <p key={i}>{s}</p>)}
          <p>
            Verify every change before saving. Only include genuine
            achievements.
          </p>
          {doc.suggestions?.map((s, i) => (
            <article key={i} className={card}>
              <p>Original text · {s.original}</p>
              <label>
                Edit suggestion
                <textarea
                  className={field}
                  value={s.suggested}
                  onChange={(e) =>
                    set({
                      ...doc,
                      suggestions: doc.suggestions.map((t, j) =>
                        i === j ? { ...t, suggested: e.target.value } : t,
                      ),
                    })
                  }
                />
              </label>
              <p>Reason · {s.reason}</p>
              <button
                disabled={!draft.includes(s.original)}
                className={btn}
                onClick={() =>
                  change([
                    ...edits,
                    draft.replace(s.original, () => s.suggested),
                  ])
                }
              >
                Accept suggestion
              </button>{" "}
              <button
                onClick={() =>
                  set({
                    ...doc,
                    suggestions: doc.suggestions.filter((t) => t !== s),
                  })
                }
              >
                Reject suggestion
              </button>
            </article>
          ))}
          <div className="grid md:grid-cols-2 gap-3">
            <label>
              Original text
              <textarea readOnly className={field} rows={15} value={doc.text} />
            </label>
            <label>
              Improved version
              <textarea
                className={field}
                rows={15}
                value={draft}
                onChange={(e) => change([...edits.slice(-49), e.target.value])}
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              disabled={!edits.length}
              onClick={() => change(edits.slice(0, -1))}
            >
              Undo
            </button>
            <button
              className={btn}
              disabled={!draft.trim() || draft === doc.text}
              onClick={() =>
                act(async () => {
                  const r = await apiFetch<Version>(url + "/versions", {
                    method: "POST",
                    body: JSON.stringify({ text: draft }),
                  });
                  await refresh(r.id);
                })
              }
            >
              Save as new version
            </button>
            <button onClick={() => act(() => download("original"))}>
              Download original
            </button>
            {["pdf", "docx"].map((f) => (
              <button key={f} onClick={() => act(() => download(f))}>
                Export saved {f.toUpperCase()}
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
