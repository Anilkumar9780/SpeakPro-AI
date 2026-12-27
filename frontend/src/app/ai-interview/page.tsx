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
  "My Resumes",
  "Job Match AI",
  "AI Interviews",
  "Performance",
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
  completed: number;
  resume?: number;
  competencies: string[];
  missed: string[];
  rubric: Record<string, number | null>;
};
type Version = {
  role?: string;
  match_score?: number;
  confirmed?: boolean;
  step?: number;
  id: number;
  name: string;
  score: number | null;
};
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
  const [welcome, setWelcome] = useState(""),
    [userFullName, setUserFullName] = useState(""),
    [loading, setLoading] = useState(true);
  useEffect(() => {
    apiFetch<{ full_name: string }>("/api/v1/auth/me")
      .then((u) => {
        setUserFullName(u.full_name || "");
        setWelcome((u.full_name || "").split(" ")[0]);
      })
      .catch(() => {});
  }, []);
  const [filter, group] = useState("");
  const attempts = runs.filter(
    (r) => !filter || filter === r.role + " / " + r.type + " / " + r.level,
  );
  const series = attempts.map((r) => ({
    ...r,
    technical: r.rubric?.technical_knowledge,
    communication: r.rubric?.communication_clarity,
  }));
  const concepts = attempts.flatMap((r) => [...r.missed, ...r.weak]);
  const previous = attempts.at(-2),
    recent = attempts.at(-1);
  const followThrough =
    filter && previous && recent
      ? Array.from(new Set([...previous.weak, ...previous.missed])).map(
          (topic) => {
            const repeated = [...recent.weak, ...recent.missed].some(
              (s) => s.toLowerCase() === topic.toLowerCase(),
            );
            const addressed = recent.strong.some((s) =>
              s.toLowerCase().includes(topic.toLowerCase()),
            );
            return {
              topic,
              status: repeated
                ? "Still flagged"
                : addressed
                  ? "Now cited as a strength"
                  : "No direct reassessment",
            };
          },
        )
      : [];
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
    const raw = (new URLSearchParams(location.search).get("tab") || "").toLowerCase();
    const map: Record<string, number> = {
      "0": 0,
      overview: 0,
      "1": 1,
      resumes: 1,
      "my-resumes": 1,
      ats: 1,
      "ats-checker": 1,
      "2": 2,
      "job-match": 2,
      "3": 3,
      interviews: 3,
      "ai-interviews": 3,
      "4": 4,
      performance: 4,
    };
    if (raw in map) go(map[raw]);
    void refresh().finally(() => setLoading(false));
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
      <header className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <p className="text-violet-600 font-semibold text-sm">SpeakPro AI</p>
          <h1 className="text-3xl font-bold tracking-tight">
            Interview Studio
          </h1>
        </div>
        {tab === 0 && (
          <a className={btn} href={current ? `/ai-interview/setup?resumeId=${current.id}` : "/ai-interview/setup"}>
            + Start New Interview
          </a>
        )}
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
      {loading && (
        <div
          role="status"
          className="animate-pulse bg-violet-100 dark:bg-violet-950 rounded-2xl p-10"
        >
          Loading preparation history…
        </div>
      )}
      {!loading && tab === 0 && !current && (
        <section className={card + " md:p-10"}>
          <UploadCloud size={34} className="text-violet-600" />
          <h2 className="text-3xl font-semibold">
            Prepare for your next opportunity.
          </h2>
          <p>
            Upload your resume to receive personalized feedback and practice
            interviews based on your experience.
          </p>
          <div className="flex flex-wrap gap-4">
            <button className={btn} onClick={() => go(1)}>
              Upload Resume
            </button>
            <a className="rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm font-semibold hover:bg-violet-500/10" href="/ai-interview/setup">
              Practice Without Resume
            </a>
          </div>
        </section>
      )}
      {tab === 0 && current && (
        <section className={card}>
          <p>Welcome back{welcome ? ", " + welcome : ""}</p>
          <h2 className="text-xl font-bold">
            {current.role || latest?.role || "Choose a target role"}
          </h2>
          <p>
            Active resume · #{id} {current.name}
          </p>
          <button
            className="text-violet-600 font-semibold"
            onClick={() => {
              if (current) location.assign(`/ai-interview/setup?resumeId=${current.id}`);
              else go(1);
            }}
          >
            Start a personalized AI interview with this resume →
          </button>
          <div className="flex gap-4 flex-wrap text-sm">
            {[
              "Analyze Resume",
              "Match Job Description",
              "View Previous Reports",
            ].map((t, i) => (
              <button
                className="underline underline-offset-4"
                key={t}
                onClick={() => go([1, 2, 4][i])}
              >
                {t}
              </button>
            ))}
          </div>
        </section>
      )}
      {tab === 0 && current && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Score label="Estimated ATS compatibility" value={current?.score} />
            <Score label="Job description match" value={current.match_score} />
            {latest && <Score label="Latest interview" value={latest.score} />}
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
          {latest && (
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
          )}
        </>
      )}
      {tab > 0 && tab < 3 && (
        <section className={card}>
          {(tab === 1 || (!current && tab === 2)) && (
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
              <a
                className="rounded-xl border border-violet-500/40 bg-violet-500/10 px-3 py-2 text-xs font-semibold text-violet-400 hover:bg-violet-500/20 shrink-0"
                href={`/my-resumes/${id}/optimize`}
              >
                Optimize &amp; ATS
              </a>
            )}
            {id > 0 && (
              <a
                className={btn + " shrink-0"}
                href={`/ai-interview/setup?resumeId=${id}`}
              >
                Use for Interview
              </a>
            )}
            <a
              className="rounded-xl border border-slate-300 dark:border-slate-600 px-3 py-2 text-xs font-semibold shrink-0 hover:bg-violet-500/10"
              href="/my-resumes"
            >
              All Resumes
            </a>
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
      {tab > 0 && tab < 3 && (
        <Workspace
          versionsName={current?.name}
          defaultName={userFullName}
          key={id}
          id={id}
          tab={tab}
          go={go}
          refresh={refresh}
        />
      )}
      {tab === 3 && (
        <AIInterviewsLanding
          runs={runs}
          latest={latest}
          scores={scores}
          retry={retry}
        />
      )}
      {((tab === 0 && runs.length > 0) || tab === 4) && (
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
                    new Set(
                      runs.map(
                        (r) => r.role + " / " + r.type + " / " + r.level,
                      ),
                    ),
                  ).map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
              <p>
                Recurring mistakes and missed concepts ·{" "}
                {recurring.join(", ") || "No recurring evidence yet"}
              </p>
              {followThrough.length > 0 && (
                <details>
                  <summary>Previous feedback check</summary>
                  {followThrough.map((f) => (
                    <p key={f.topic}>
                      {f.topic} · {f.status}
                    </p>
                  ))}
                </details>
              )}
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
                <p className="text-sm mb-3">
                  {r.completed} core answers · {r.seconds}s ·{" "}
                  {r.resume ? "Resume #" + r.resume : "No linked resume"}
                </p>
                <div className="flex flex-wrap gap-4 text-sm">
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
  issues?: {
    section: string;
    problem: string;
    original: string;
    explanation: string;
    fix: string;
    severity: string;
  }[];
  details?: {
    requirement: string;
    category: string;
    status: string;
    evidence: string;
  }[];
  target?: {
    title: string;
    seniority: string;
    communication: string[];
    certifications: string[];
  };
  score: number | null;
  breakdown: Check[];
  [key: string]: unknown;
};
type Analysis = {
  quality?: {
    section: string;
    observation: string;
    original: string;
    question: string;
  }[];
  claims?: {
    field: string;
    value: string;
    source: string;
    evidence: string;
    verification_status: string;
  }[];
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
function AIInterviewsLanding({
  runs,
  latest,
  scores,
  retry,
}: {
  runs: Attempt[];
  latest?: Attempt;
  scores: number[];
  retry: (id: number, weak?: boolean) => Promise<void>;
}) {
  const [incomplete, setIncomplete] = useState<
    {
      id: number;
      target_role: string;
      interview_type: string;
      difficulty: string;
      duration_minutes: number;
      status: string;
    }[]
  >([]);

  useEffect(() => {
    apiFetch<{
      interviews: {
        id: number;
        target_role: string;
        interview_type: string;
        difficulty: string;
        duration_minutes: number;
        status: string;
      }[];
    }>("/api/v1/interviews/history")
      .then((d) => {
        setIncomplete(
          (d.interviews || []).filter((i) => i.status !== "completed"),
        );
      })
      .catch(() => {});
  }, []);

  const avg = scores.length
    ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
    : null;

  return (
    <div className="space-y-6">
      <section className={card + " md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4"}>
        <div className="space-y-1.5">
          <h2 className="text-2xl font-bold tracking-tight">AI Interviews</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Practice realistic interviews tailored to your experience, resume and target job.
          </p>
        </div>
        <a href="/ai-interview/setup" className={btn + " shrink-0 text-center"}>
          + Start New Interview
        </a>
      </section>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className={card}>
          <div className="text-xs text-slate-500 dark:text-slate-400">Completed Interviews</div>
          <div className="text-3xl font-bold">{runs.length}</div>
        </div>
        <div className={card}>
          <div className="text-xs text-slate-500 dark:text-slate-400">Average Practice Score</div>
          <div className="text-3xl font-bold">{avg == null ? "—" : `${avg}/100`}</div>
        </div>
        <div className={card}>
          <div className="text-xs text-slate-500 dark:text-slate-400">Incomplete Sessions</div>
          <div className="text-3xl font-bold">{incomplete.length}</div>
        </div>
      </div>

      {incomplete.length > 0 && (
        <section className={card}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold">Resume Incomplete Interviews</h3>
            <a href="/ai-interview/history" className="text-xs text-violet-500 hover:underline">
              Manage all
            </a>
          </div>
          <div className="space-y-2.5">
            {incomplete.slice(0, 5).map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-700 p-3.5"
              >
                <div>
                  <div className="font-medium text-sm">{item.target_role}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {item.interview_type} • {item.difficulty} • {item.duration_minutes} min • {item.status.replace("_", " ")}
                  </div>
                </div>
                <a
                  href={`/ai-interview/device-check?id=${item.id}`}
                  className={btn + " !py-1.5 !px-3 !text-xs"}
                >
                  Resume
                </a>
              </div>
            ))}
          </div>
        </section>
      )}

      {latest && (latest.practice?.length > 0 || latest.weak?.length > 0) && (
        <section className={card}>
          <h3 className="font-semibold">Recommended Practice</h3>
          <div className="grid md:grid-cols-2 gap-3 text-sm">
            {(latest.practice?.length ? latest.practice : latest.weak)
              .slice(0, 4)
              .map((item, i) => (
                <div
                  key={i}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 p-3"
                >
                  {item}
                </div>
              ))}
          </div>
        </section>
      )}

      <section className={card}>
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-semibold">Recent Completed Interviews</h3>
          <a href="/ai-interview/history" className="text-xs text-violet-500 hover:underline">
            View full history
          </a>
        </div>
        {!runs.length ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            You have not completed an AI interview yet. Click &ldquo;+ Start New Interview&rdquo; to begin.
          </p>
        ) : (
          <div className="space-y-3">
            {runs
              .slice(-6)
              .reverse()
              .map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-700 pt-3"
                >
                  <div>
                    <a
                      href={`/ai-interview/result/${r.id}`}
                      className="font-semibold text-sm hover:text-violet-500"
                    >
                      {r.role} • {r.type}
                    </a>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {r.level} • {r.date.slice(0, 10)} • Score: {r.score ?? "N/A"}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    <button onClick={() => retry(r.id)} className="underline">
                      Retry
                    </button>
                    <a href={`/ai-interview/result/${r.id}`} className="text-violet-500 font-semibold">
                      View Report
                    </a>
                  </div>
                </div>
              ))}
          </div>
        )}
      </section>
    </div>
  );
}

function Workspace({
  id,
  tab,
  go,
  refresh,
  versionsName,
  defaultName,
}: {
  versionsName?: string;
  defaultName?: string;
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
    [strict, setStrict] = useState(false),
    [kind, type] = useState("Technical"),
    [level, difficulty] = useState("Intermediate"),
    [minutes, duration] = useState(30),
    [name, candidate] = useState(defaultName || "");
  const draft = edits.at(-1) ?? doc?.text ?? "";
  function apply(d: Analysis) {
    set(d);
    target({ ...blank, ...d.job });
    candidate(String(d.profile?.full_name || defaultName || ""));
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
    if (!r.ok)
      throw Error(
        "Export could not preserve the text. Try DOCX or review special characters.",
      );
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
          focus_mode: strict ? "strict" : "practice",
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
      {tab === 1 && doc?.ats && (
        <section className={card}>
          <h2 className="font-bold">
            Parsing confidence · {String(doc.ats.confidence)}
          </h2>
          <Details
            data={doc.ats}
            keys={["passed", "warnings", "critical", "recommendations"]}
          />
          <p>Compatibility estimates cannot guarantee selection.</p>
          {doc.ats.issues?.map((item, i) => (
            <details key={i}>
              <summary>
                {item.severity} · {item.section} · {item.problem}
              </summary>
              <blockquote>{item.original}</blockquote>
              <p>
                {item.explanation} {item.fix}
              </p>
            </details>
          ))}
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
          <details>
            <summary>Sources and verification status</summary>
            {doc.claims?.map((c, i) => (
              <div key={i} className="py-2 border-b break-words">
                <strong>
                  {c.field.replaceAll("_", " ")} · {c.value || "Missing"}
                </strong>
                <p>
                  {c.verification_status.replaceAll("_", " ")} · {c.source}
                </p>
                <blockquote>{c.evidence}</blockquote>
              </div>
            ))}
          </details>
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
      {(tab === 3 || (tab === 2 && id > 0)) && (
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
          {id > 0 && !doc?.confirmed && (
            <button className={btn} onClick={() => go(1)}>
              Confirm your resume before comparing
            </button>
          )}
          {id > 0 && doc?.confirmed && (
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
          {doc?.match && (
            <div className="space-y-3">
              <h3 className="font-semibold">
                Requirement evidence · {doc.match.target?.title}{" "}
                {doc.match.target?.seniority}
              </h3>
              {doc.match.details?.map((r, i) => (
                <details key={i}>
                  <summary>
                    {r.category} · {r.requirement} · {r.status}
                  </summary>
                  <p>
                    {r.evidence ||
                      "Confirm relevant experience if you have it, or practice this requirement."}
                  </p>
                </details>
              ))}
            </div>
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
            <a className={btn} href={id ? `/ai-interview/setup?resumeId=${id}` : "/ai-interview/setup"}>
              Start AI Interview
            </a>
          )}
        </section>
      )}
      {tab === 3 && (
        <section className={card}>
          <h2 className="font-bold">Set up practice</h2>
          <label className="block">
            <input
              type="checkbox"
              checked={strict}
              onChange={(e) => setStrict(e.target.checked)}
            />{" "}
            Strict interview · camera and screen sharing required
          </label>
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
                "Managerial",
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
              {[
                "Beginner",
                "Junior",
                "Mid-level",
                "Intermediate",
                "Senior",
                "Lead",
              ].map((s) => (
                <option key={s}>{s}</option>
              ))}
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
          <button
            className={btn}
            disabled={!name.trim() || !job.role.trim()}
            onClick={() => act(start)}
          >
            Continue to device check
          </button>{" "}
          <a href="/ai-interview/setup">Advanced setup</a>
        </section>
      )}
      {tab === 1 && doc?.text && (
        <section className={card}>
          <h2 className="font-bold">Resume content quality</h2>
          <p>
            Review writing and supporting examples separately from file
            compatibility.
          </p>
          {doc.quality?.map((q) => (
            <details key={q.section}>
              <summary className="capitalize">
                {q.section.replaceAll("_", " ")} · {q.observation}
              </summary>
              <blockquote className="my-2 whitespace-pre-wrap">
                {q.original}
              </blockquote>
              <p>{q.question}</p>
            </details>
          ))}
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
                Ignore suggestion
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
