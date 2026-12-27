"use client";

import { backendFetch } from "@/lib/api";

import React, {
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Maximize,
  Mic,
  Monitor,
  RefreshCw,
  ShieldAlert,
  Volume2,
  XCircle,
} from "lucide-react";
import { API_BASE } from "@/lib/api";
import { AIInterviewItem, interviewMediaBridge } from "@/lib/aiInterviewTypes";

function DeviceCheckContent() {
  const router = useRouter();
  const params = useSearchParams();
  const interviewId = params.get("id");

  const [interview, setInterview] = useState<AIInterviewItem | null>(null);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [mics, setMics] = useState<MediaDeviceInfo[]>([]);
  const [speakers, setSpeakers] = useState<MediaDeviceInfo[]>([]);
  const [selectedCam, setSelectedCam] = useState("default");
  const [selectedMic, setSelectedMic] = useState("default");
  const [selectedSpeaker, setSelectedSpeaker] = useState("default");

  const [camOk, setCamOk] = useState(false);
  const [micOk, setMicOk] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [screenOk, setScreenOk] = useState(false);
  const [screenSurface, setScreenSurface] = useState<string>("not shared");
  const [screenConsent, setScreenConsent] = useState(false);
  const [aiReady, setAiReady] = useState<{ backend: boolean; ollama: boolean }>(
    {
      backend: false,
      ollama: false,
    },
  );
  const [speakerStatus, setSpeakerStatus] = useState<string | null>(null);
  const [prepared, ready] = useState(false);
  const [prepFailed, showRetry] = useState(false);
  const preparing = useRef(false);
  async function prepare() {
    if (!interviewId || preparing.current) return;
    preparing.current = true;
    showRetry(false);
    try {
      const res = await backendFetch(
        API_BASE + "/api/v1/interviews/" + interviewId + "/prepare",
        { method: "POST", signal: AbortSignal.timeout(90000) },
      );
      if (!res.ok || !(await res.json()).ready) throw Error();
      ready(true);
    } catch {
      showRetry(true);
    } finally {
      preparing.current = false;
    }
  }
  const [error, setError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const animRef = useRef<number | null>(null);

  useEffect(() => {
    if (!interviewId) return;
    backendFetch(`${API_BASE}/api/v1/interviews/${interviewId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setInterview(d);
      })
      .catch(() => {});

    backendFetch(`${API_BASE}/api/v1/health`)
      .then((r) => (r.ok ? r.json() : null))
      .then((h) => {
        if (h) {
          setAiReady({
            backend: true,
            ollama: Boolean(h.ollama?.connected),
          });
        }
      })
      .catch(() => {});

    // Pre-generate personalized opening question audio & warm up models during device check
    void prepare();
  }, [interviewId]);

  const stopLocalPreview = useCallback(() => {
    if (animRef.current) cancelAnimationFrame(animRef.current);
    animRef.current = null;
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
  }, []);

  const checkDevices = useCallback(async () => {
    setError(null);
    stopLocalPreview();
    setCamOk(false);
    setMicOk(false);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video:
          selectedCam !== "default"
            ? { deviceId: { exact: selectedCam } }
            : true,
        audio: {
          deviceId:
            selectedMic !== "default" ? { exact: selectedMic } : undefined,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;

      const vTrack = stream.getVideoTracks()[0];
      const aTrack = stream.getAudioTracks()[0];
      setCamOk(
        Boolean(vTrack && vTrack.enabled && vTrack.readyState === "live"),
      );
      setMicOk(
        Boolean(aTrack && aTrack.enabled && aTrack.readyState === "live"),
      );

      if (videoRef.current && vTrack) {
        videoRef.current.srcObject = new MediaStream([vTrack]);
      }

      const ctx = new AudioContext();
      if (ctx.state === "suspended") await ctx.resume();
      audioCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(new MediaStream([aTrack]));
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) {
          const v = (buf[i] - 128) / 128;
          sum += v * v;
        }
        setMicLevel(Math.min(1, Math.sqrt(sum / buf.length) * 6));
        animRef.current = requestAnimationFrame(tick);
      };
      tick();

      const devs = await navigator.mediaDevices.enumerateDevices();
      setCameras(
        devs.filter((d) =>
          d.kind === "audioinput" ? false : d.kind === "videoinput",
        ),
      );
      setMics(devs.filter((d) => d.kind === "audioinput"));
      setSpeakers(devs.filter((d) => d.kind === "audiooutput"));
    } catch (err) {
      // Fallback: try audio-only if camera is unavailable in Practice Mode
      try {
        const audioOnly = await navigator.mediaDevices.getUserMedia({
          audio: true,
        });
        mediaStreamRef.current = audioOnly;
        const aTrack = audioOnly.getAudioTracks()[0];
        setMicOk(Boolean(aTrack && aTrack.readyState === "live"));
        setCamOk(false);
        setError("Camera unavailable or denied. Microphone verified.");
      } catch {
        setError(
          err instanceof Error
            ? err.message
            : "Camera/Microphone permission denied.",
        );
      }
    }
  }, [selectedCam, selectedMic, stopLocalPreview]);

  useEffect(() => {
    checkDevices();
    return () => stopLocalPreview();
  }, [checkDevices, stopLocalPreview]);

  const startScreenShare = async () => {
    if (!screenConsent) {
      setError("Please confirm screen-sharing consent before starting.");
      return;
    }
    setError(null);
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface: "monitor" } as MediaTrackConstraints,
        audio: false,
      });
      const vTrack = displayStream.getVideoTracks()[0];
      const settings = (vTrack?.getSettings?.() || {}) as MediaTrackSettings & {
        displaySurface?: string;
      };
      setScreenSurface(settings.displaySurface || "shared");
      setScreenOk(Boolean(vTrack && vTrack.readyState === "live"));
      interviewMediaBridge.screenStream = displayStream;

      if (screenVideoRef.current) {
        screenVideoRef.current.srcObject = displayStream;
      }
      vTrack.onended = () => {
        setScreenOk(false);
        setScreenSurface("stopped");
        interviewMediaBridge.screenStream = null;
      };
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Screen sharing was cancelled.",
      );
    }
  };

  const testSpeaker = async () => {
    setSpeakerStatus("Playing test chime...");
    try {
      const res = await backendFetch(`${API_BASE}/api/tts/speak`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: "Audio check complete. Good luck with your interview.",
          speed: 1.0,
        }),
      });
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      if (selectedSpeaker !== "default" && "setSinkId" in audio) {
        (
          audio as HTMLAudioElement & {
            setSinkId: (id: string) => Promise<void>;
          }
        )
          .setSinkId(selectedSpeaker)
          .catch(() => {});
      }
      audio.onended = () => {
        URL.revokeObjectURL(url);
        setSpeakerStatus("Speaker working.");
      };
      await audio.play();
    } catch {
      setSpeakerStatus("Speaker test failed.");
    }
  };

  const isStrict = interview?.focus_mode === "strict";
  const canStart =
    prepared && micOk && aiReady.backend && (!isStrict || (camOk && screenOk));

  const handleStartInterview = async () => {
    if (!interviewId || !canStart || interviewMediaBridge.playbackContext)
      return;
    const playback = new AudioContext();
    interviewMediaBridge.playbackContext = playback;
    void playback.resume().catch(console.error);
    interviewMediaBridge.selectedMicId = selectedMic;
    interviewMediaBridge.selectedSpeakerId = selectedSpeaker;
    interviewMediaBridge.selectedCameraId = selectedCam;
    interviewMediaBridge.cameraEnabled = camOk;

    if (document.documentElement.requestFullscreen) {
      try {
        await document.documentElement.requestFullscreen();
      } catch {
        // Fullscreen may require user gesture or browser allowance; room handles recovery
      }
    }
    try {
      const response = await backendFetch(
        `${API_BASE}/api/v1/interviews/${interviewId}/start`,
        { method: "POST" },
      );
      if (!response.ok)
        throw new Error(`Interview start failed (HTTP ${response.status})`);
    } catch (err) {
      interviewMediaBridge.playbackContext = null;
      void playback.close();
      setError(String(err));
      return;
    }
    // Transfer ownership before unmount cleanup. Reopening the camera immediately
    // can fail on Windows and would also lose the verified microphone.
    interviewMediaBridge.verifiedStream = mediaStreamRef.current;
    mediaStreamRef.current = null;
    stopLocalPreview();
    router.push(`/ai-interview/session/${interviewId}`);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <Link
            href={`/ai-interview/setup?id=${interviewId || ""}`}
            className="text-xs text-indigo-400 hover:underline inline-flex items-center gap-1 mb-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Setup
          </Link>
          <h1 className="text-2xl font-bold tracking-tight">
            Device &amp; Screen Check
          </h1>
          <p className="text-xs text-muted-foreground">
            Steps 4–6 of 6 •{" "}
            {interview
              ? `${interview.target_role} (${interview.focus_mode.toUpperCase()} Mode)`
              : "Verifying hardware"}
          </p>
        </div>

        <button
          type="button"
          onClick={checkDevices}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border text-xs font-medium hover:bg-muted"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Retry Device Check
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-400">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Camera & Audio Verification */}
        <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Camera className="h-4 w-4 text-indigo-400" /> Camera &amp;
              Microphone
            </h2>
            <span className="text-xs flex items-center gap-1">
              {camOk ? (
                <span className="text-emerald-400 inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Cam Ready
                </span>
              ) : (
                <span className="text-amber-400 inline-flex items-center gap-1">
                  <XCircle className="h-3.5 w-3.5" />{" "}
                  {isStrict ? "Cam Required" : "Cam Optional"}
                </span>
              )}
            </span>
          </div>

          <div className="aspect-video rounded-xl bg-black/80 overflow-hidden border border-border flex items-center justify-center">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="space-y-1">
              <label className="text-muted-foreground">Camera</label>
              <select
                value={selectedCam}
                onChange={(e) => setSelectedCam(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg bg-background border border-border"
              >
                <option value="default">Default Camera</option>
                {cameras.map((c) => (
                  <option key={c.deviceId} value={c.deviceId}>
                    {c.label || "Camera"}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-muted-foreground">Microphone</label>
              <select
                value={selectedMic}
                onChange={(e) => setSelectedMic(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg bg-background border border-border"
              >
                <option value="default">Default Microphone</option>
                {mics.map((m) => (
                  <option key={m.deviceId} value={m.deviceId}>
                    {m.label || "Microphone"}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1 text-muted-foreground">
                <Mic className="h-3.5 w-3.5" /> Live Microphone Level
              </span>
              <span className={micOk ? "text-emerald-400" : "text-rose-400"}>
                {micOk ? "Mic Active" : "Mic Unavailable"}
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-muted overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-all duration-75"
                style={{ width: `${Math.round(micLevel * 100)}%` }}
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <select
              value={selectedSpeaker}
              onChange={(e) => setSelectedSpeaker(e.target.value)}
              className="flex-1 px-2.5 py-2 rounded-lg bg-background border border-border text-xs"
            >
              <option value="default">Default Speaker</option>
              {speakers.map((s) => (
                <option key={s.deviceId} value={s.deviceId}>
                  {s.label || "Speaker"}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={testSpeaker}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border text-xs hover:bg-muted"
            >
              <Volume2 className="h-3.5 w-3.5" /> Test Speaker
            </button>
          </div>
          {speakerStatus && (
            <p className="text-[11px] text-indigo-400">{speakerStatus}</p>
          )}
        </div>

        {/* Screen Sharing & Readiness */}
        <div className="rounded-2xl border border-border bg-card p-5 space-y-4 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <Monitor className="h-4 w-4 text-violet-400" /> Screen Sharing
                &amp; Readiness
              </h2>
              <span
                className={`text-xs ${screenOk ? "text-emerald-400" : "text-muted-foreground"}`}
              >
                {screenOk
                  ? `Active (${screenSurface})`
                  : isStrict
                    ? "Required"
                    : "Optional"}
              </span>
            </div>

            <div className="rounded-xl bg-muted/40 border border-border p-3.5 text-xs space-y-1.5">
              <div className="font-semibold flex items-center gap-1.5">
                <ShieldAlert className="h-3.5 w-3.5 text-indigo-400" /> Screen
                Sharing Privacy Notice
              </div>
              <p className="text-muted-foreground text-[11px]">
                Screen sharing runs locally in your browser to simulate a
                proctored technical interview. No screen video is recorded or
                uploaded.{" "}
                {isStrict ? "Please select Entire Screen for Strict Mode." : ""}
              </p>
              <label className="flex items-center gap-2 pt-1 text-[11px]">
                <input
                  type="checkbox"
                  checked={screenConsent}
                  onChange={(e) => setScreenConsent(e.target.checked)}
                />
                I understand and consent to local screen sharing for this
                interview
              </label>
            </div>

            <div className="aspect-video rounded-xl bg-black/70 border border-border overflow-hidden flex items-center justify-center">
              {screenOk ? (
                <video
                  ref={screenVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-contain"
                />
              ) : (
                <button
                  type="button"
                  onClick={startScreenShare}
                  className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold"
                >
                  Share Screen Now
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded-lg border border-border flex items-center justify-between">
                <span>Backend API</span>
                <span
                  className={
                    aiReady.backend
                      ? "text-emerald-400 font-medium"
                      : "text-rose-400"
                  }
                >
                  {aiReady.backend ? "Ready" : "Offline"}
                </span>
              </div>
              <div className="p-2.5 rounded-lg border border-border flex items-center justify-between">
                <span>Ollama LLM</span>
                <span
                  className={
                    aiReady.ollama
                      ? "text-emerald-400 font-medium"
                      : "text-amber-400"
                  }
                >
                  {aiReady.ollama ? "Ready" : "Offline"}
                </span>
              </div>
            </div>
          </div>

          <p role="status">
            {prepared
              ? "Interviewer ready"
              : prepFailed
                ? "Opening audio unavailable. Check your local speech models."
                : "Preparing your first question and voice…"}
          </p>
          {prepFailed && <button onClick={prepare}>Retry preparation</button>}
          <button
            type="button"
            disabled={!canStart}
            onClick={handleStartInterview}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-40 text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-lg"
          >
            <Maximize className="h-4 w-4" /> Enter Fullscreen &amp; Start
            Interview
          </button>
        </div>
      </div>
    </div>
  );
}

export default function DeviceCheckPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-sm text-muted-foreground">
          Loading device check...
        </div>
      }
    >
      <DeviceCheckContent />
    </Suspense>
  );
}
