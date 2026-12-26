"use client";

import { backendFetch } from "@/lib/api";

import React, { useEffect, useRef, useState } from "react";
import { Mic, Square, Volume2 } from "lucide-react";
import { API_BASE, apiFetch } from "@/lib/api";

interface Drill {
  id: string;
  focus_area: string;
  title: string;
  tip: string;
  hindi_tip: string;
  words: Array<{ word: string; syllables: string; stress: string }>;
  sentence: string;
}

interface EvalResult {
  target_text: string;
  transcript: string;
  duration_sec: number;
  speech_rate_wpm: number;
  avg_recognition_confidence: number | null;
  mismatched_words: string[];
  uncertain_words: string[];
  feedback: string;
  disclaimer: string;
}

function encodeWav(samples: Float32Array, sampleRate: number): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, samples.length * 2, true);
  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }
  return new Blob([buffer], { type: "audio/wav" });
}

export default function PronunciationPage() {
  const [drills, setDrills] = useState<Drill[]>([]);
  const [selected, setSelected] = useState<Drill | null>(null);
  const [recording, setRecording] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [result, setResult] = useState<EvalResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const chunksRef = useRef<Float32Array[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const procRef = useRef<ScriptProcessorNode | null>(null);

  useEffect(() => {
    apiFetch<Drill[]>("/api/pronunciation/drills")
      .then((data) => {
        setDrills(data);
        if (data.length > 0) setSelected(data[0]);
      })
      .catch(() => {});
  }, []);

  const playReference = async (text: string) => {
    try {
      const res = await backendFetch(`${API_BASE}/api/pronunciation/reference-audio`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, speed: 0.9 }),
      });
      const blob = await res.blob();
      new Audio(URL.createObjectURL(blob)).play().catch(() => {});
    } catch {
      // ignore
    }
  };

  const startRecording = async () => {
    setError(null);
    setResult(null);
    chunksRef.current = [];
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const ctx = new AudioContext({ sampleRate: 16000 });
      audioCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const proc = ctx.createScriptProcessor(4096, 1, 1);
      procRef.current = proc;
      proc.onaudioprocess = (e) => {
        chunksRef.current.push(new Float32Array(e.inputBuffer.getChannelData(0)));
      };
      src.connect(proc);
      proc.connect(ctx.destination);
      setRecording(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Microphone access failed");
    }
  };

  const stopAndEvaluate = async () => {
    setRecording(false);
    procRef.current?.disconnect();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    const sr = audioCtxRef.current?.sampleRate || 16000;
    audioCtxRef.current?.close().catch(() => {});

    const totalLen = chunksRef.current.reduce((acc, c) => acc + c.length, 0);
    const merged = new Float32Array(totalLen);
    let pos = 0;
    for (const c of chunksRef.current) {
      merged.set(c, pos);
      pos += c.length;
    }

    const wavBlob = encodeWav(merged, sr);
    setRecordedUrl(URL.createObjectURL(wavBlob));
    if (!selected) return;

    setEvaluating(true);
    try {
      const form = new FormData();
      form.append("target_text", selected.sentence);
      form.append("focus_area", selected.focus_area);
      form.append("audio", wavBlob, "attempt.wav");
      const res = await apiFetch<EvalResult>("/api/pronunciation/evaluate", {
        method: "POST",
        body: form,
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Evaluation failed");
    } finally {
      setEvaluating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Pronunciation Trainer</h1>
        <p className="text-sm text-muted-foreground">
          Clarity-focused drills for Hindi speakers (V/W, TH, S/SH, vowels, ending consonants, word stress)
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="space-y-2.5">
          {drills.map((d) => (
            <button
              key={d.id}
              onClick={() => {
                setSelected(d);
                setResult(null);
              }}
              className={`w-full text-left p-3.5 rounded-xl border transition-colors ${
                selected?.id === d.id
                  ? "border-indigo-500 bg-indigo-500/10"
                  : "border-border bg-card hover:bg-muted/50"
              }`}
            >
              <div className="text-xs font-semibold text-indigo-400">{d.focus_area}</div>
              <div className="text-sm font-medium mt-0.5">{d.title}</div>
            </button>
          ))}
        </div>

        {selected && (
          <div className="lg:col-span-2 rounded-xl border border-border bg-card p-6 space-y-5">
            <div>
              <h2 className="text-lg font-semibold">{selected.title}</h2>
              <p className="text-sm text-muted-foreground mt-1">{selected.tip}</p>
              <p className="text-xs bg-muted/60 p-2.5 rounded-lg mt-2">{selected.hindi_tip}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {selected.words.map((w, idx) => (
                <div key={idx} className="p-3 rounded-lg border border-border bg-background space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm">{w.word}</span>
                    <button onClick={() => playReference(w.word.replace("/", " "))} className="text-indigo-400">
                      <Volume2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="text-xs text-muted-foreground">{w.syllables}</div>
                  <div className="text-[11px] text-amber-400">{w.stress}</div>
                </div>
              ))}
            </div>

            <div className="p-4 rounded-xl bg-muted/40 border border-border space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Practice Sentence
              </div>
              <p className="text-base font-medium">{selected.sentence}</p>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  onClick={() => playReference(selected.sentence)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-border text-xs font-medium hover:bg-muted"
                >
                  <Volume2 className="h-4 w-4" /> Reference Audio
                </button>

                {!recording ? (
                  <button
                    onClick={startRecording}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-semibold"
                  >
                    <Mic className="h-4 w-4" /> Record Yourself
                  </button>
                ) : (
                  <button
                    onClick={stopAndEvaluate}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-500 hover:bg-rose-600 text-white text-xs font-semibold animate-pulse"
                  >
                    <Square className="h-4 w-4" /> Stop & Analyze
                  </button>
                )}

                {recordedUrl && (
                  <audio controls src={recordedUrl} className="h-8" />
                )}
              </div>
            </div>

            {evaluating && <p className="text-xs text-muted-foreground animate-pulse">Running local Whisper audio analysis...</p>}
            {error && <p className="text-xs text-rose-400">{error}</p>}

            {result && (
              <div className="p-4 rounded-xl border border-border bg-background space-y-2 text-sm">
                <div>
                  <span className="text-muted-foreground">Heard: </span>
                  <span className="font-medium">{result.transcript || "(none)"}</span>
                </div>
                <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                  <span>Duration: {result.duration_sec}s</span>
                  <span>Pace: {result.speech_rate_wpm} WPM</span>
                  <span>
                    Whisper Recognition Certainty:{" "}
                    {result.avg_recognition_confidence !== null
                      ? `${Math.round(result.avg_recognition_confidence * 100)}%`
                      : "N/A"}
                  </span>
                </div>
                <p className="text-xs text-emerald-400">{result.feedback}</p>
                <p className="text-[11px] text-muted-foreground">{result.disclaimer}</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
