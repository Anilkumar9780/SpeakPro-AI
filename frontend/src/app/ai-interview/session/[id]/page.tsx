"use client";

import { backendFetch } from "@/lib/api";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Code2,
  Download,
  Maximize,
  Mic,
  MicOff,
  Monitor,
  PhoneOff,
  RefreshCw,
  Sparkles,
  Volume2,
  Wifi,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { API_BASE, WS_BASE } from "@/lib/api";
import { audioSessionManager } from "@/lib/audioSessionManager";
import {
  AIInterviewItem,
  InterviewProgress,
  interviewMediaBridge,
} from "@/lib/aiInterviewTypes";
import { SpeechCaptionSyncManager } from "@/lib/speechCaptionSync";

export default function LiveAIInterviewRoom() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const interviewId = params.id;

  const [interview, setInterview] = useState<AIInterviewItem | null>(null);
  const [progress, setProgress] = useState<InterviewProgress | null>(null);
  const [statusLabel, setStatusLabel] = useState(
    "Connecting to interviewer...",
  );
  const [interviewState, setInterviewState] = useState("INITIALIZING");
  const [displayedQuestion, setDisplayedQuestion] = useState(
    "Preparing your first question...",
  );
  const [showCaptions, setShowCaptions] = useState(true);

  const [connected, setConnected] = useState(false);
  const avatar = useRef<HTMLDivElement>(null);
  const lastSpeech = useRef(0);
  const [muted, setMuted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [timerStarted, setTimerStarted] = useState(false);
  const [needsFullscreenEntry, setNeedsFullscreenEntry] = useState(false);
  const [fullscreenError, setFullscreenError] = useState<string | null>(null);
  const [startupError, setStartupError] = useState<string | null>(null);
  const [camActive, setCamActive] = useState(false);
  const [screenActive, setScreenActive] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [remainingSec, setRemainingSec] = useState(1800);
  const [focusWarning, setFocusWarning] = useState<string | null>(null);
  const [screenWarning, setScreenWarning] = useState(false);

  // Optional Coding Challenge state
  const [codingOpen, setCodingOpen] = useState(false);
  const [codingLang, setCodingLang] = useState("javascript");
  const [challenge, setChallenge] = useState<any>(null);
  const [generatingChallenge, setGeneratingChallenge] = useState(false);
  const [codeValue, setCodeValue] = useState("");
  const [codeReview, setCodeReview] = useState<any>(null);
  const [submittingCode, setSubmittingCode] = useState(false);

  // Local Full-Interview Recording state
  const [isRecording, setIsRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordingUrlRef = useRef<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const workletRef = useRef<AudioWorkletNode | null>(null);
  const captionSyncRef = useRef(new SpeechCaptionSyncManager());
  const activeTurnIdRef = useRef(0);
  const nextPlayTimeRef = useRef(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const elapsedRef = useRef(0);
  const lastFocusEventRef = useRef(0);
  const intentionalEndRef = useRef(false);
  const firstAudioReceivedRef = useRef(false);
  const focusModeRef = useRef<"practice" | "strict">("practice");

  const [diagnostics, setDiagnostics] = useState(false);
  const [contextState, setContextState] = useState<string>("pending");
  const [timeline, setTimeline] = useState<Record<string, string>>({});
  const mark = useCallback((key: string, value = "PASS") => {
    setTimeline((prev) =>
      prev[key] === value ? prev : { ...prev, [key]: value },
    );
  }, []);
  const logDiag = useCallback(
    (stage: string, detail?: Record<string, unknown>) => {
      console.info("[AI_INTERVIEW_DIAG]", {
        interviewId,
        stage,
        wsState: wsRef.current?.readyState ?? -1,
        ...detail,
      });
    },
    [interviewId],
  );

  const stopAllPlayback = useCallback(() => {
    nextPlayTimeRef.current = 0;
    for (const src of Array.from(activeSourcesRef.current)) {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {
        // ignore
      }
      activeSourcesRef.current.delete(src);
    }
  }, []);

  const recordFocusEvent = useCallback(
    async (
      eventType: string,
      detail: string,
      countsAsInterruption: boolean,
    ) => {
      const now = Date.now();
      if (now - lastFocusEventRef.current < 800) return;
      lastFocusEventRef.current = now;
      await backendFetch(
        `${API_BASE}/api/v1/interviews/${interviewId}/events`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            event_type: eventType,
            detail,
            counts_as_interruption: countsAsInterruption,
          }),
        },
      ).catch(() => {});
    },
    [interviewId],
  );

  const cleanupAllMedia = useCallback(async () => {
    intentionalEndRef.current = true;
    stopAllPlayback();
    captionSyncRef.current.reset();
    audioSessionManager.resetAll();
    workletRef.current?.disconnect();
    workletRef.current = null;
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;
    interviewMediaBridge.clear();
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    if (wsRef.current) {
      wsRef.current.onclose = null;
      wsRef.current.close();
      wsRef.current = null;
    }
    if (document.fullscreenElement && document.exitFullscreen) {
      await document.exitFullscreen().catch(() => {});
    }
  }, [stopAllPlayback]);

  const connectInterviewWebSocket = useCallback(() => {
    wsRef.current?.close();
    stopAllPlayback();
    activeTurnIdRef.current = 0;
    setConnected(false);
    setStartupError(null);
    setStatusLabel("Connecting to interviewer...");
    logDiag("ws_connecting");

    const ws = new WebSocket(
      `${WS_BASE}/ws/interviews/${interviewId}?audio=binary`,
    );
    ws.binaryType = "arraybuffer";
    let metadata: Record<string, unknown> | null = null;
    const seen = new Set<string>();
    let completeText = "";
    const openedAt = performance.now();
    let received = 0;
    let generation = "";
    let complete = false;
    let failed = false;
    const finishPlayback = () => {
      if (
        !complete ||
        activeSourcesRef.current.size ||
        ws !== wsRef.current ||
        ws.readyState !== WebSocket.OPEN
      )
        return;
      complete = false;
      nextPlayTimeRef.current = 0;
      ws.send(
        JSON.stringify({
          type: "ai_playback_ended",
          generation_id: generation,
        }),
      );
      captionSyncRef.current.markPlaybackCompleted();
      if (completeText) setDisplayedQuestion(completeText);
    };
    wsRef.current = ws;
    audioSessionManager.registerWebSocket(ws);

    ws.onopen = () => {
      setConnected(true);
      mark("WebSocket connected");
      logDiag("ws_open");
    };

    ws.onerror = () => {
      if (ws !== wsRef.current) return;
      mark("WebSocket connected", "FAIL");
      logDiag("ws_error");
      setStartupError(
        "WebSocket connection error. Verify the FastAPI backend is running on port 8000.",
      );
    };

    ws.onclose = () => {
      if (ws !== wsRef.current) return;
      setConnected(false);
      stopAllPlayback();
      logDiag("ws_closed");
      if (!intentionalEndRef.current) {
        mark("WebSocket connected", "FAIL");
        setTimerStarted(false);
        setStartupError(
          (prev) =>
            prev || "Connection lost. Reload to resume the current question.",
        );
      }
    };

    ws.onmessage = (ev) => {
      if (ws !== wsRef.current) return;
      const binary = ev.data instanceof ArrayBuffer;
      const msg = binary ? metadata : JSON.parse(ev.data);
      if (!msg) return setStartupError("WAV frame received without metadata");
      if (binary) metadata = null;
      if (
        msg.type === "ai_audio_chunk" &&
        !binary &&
        msg.audio_base64 === null
      ) {
        metadata = msg;
        return;
      }
      if (msg.type === "opening_question") mark("Opening question created");
      if (msg.type === "tts_started") mark("TTS started");
      if (msg.state === "WAITING_FOR_CANDIDATE" && workletRef.current)
        mark("Candidate listening");
      if (msg.type === "ready") {
        mark("Session initialized");
        logDiag("session_ready");
        setStatusLabel("Preparing your first question...");
        if (msg.progress) setProgress(msg.progress);
      } else if (msg.type === "state_change") {
        logDiag("state_change", { state: msg.state });
        setInterviewState(msg.state);
        if (msg.status_label) setStatusLabel(msg.status_label);
      } else if (msg.type === "resume_question") {
        ws.send(JSON.stringify({ type: "repeat_question" }));
      } else if (msg.type === "plan_complete") {
        setProgress(msg.progress);
        void handleEndInterview();
        if (msg.progress) setProgress(msg.progress);
      } else if (msg.type === "barge_in_ack") {
        activeTurnIdRef.current = msg.turn_id ?? activeTurnIdRef.current;
        stopAllPlayback();
        captionSyncRef.current.reset();
      } else if (msg.type === "error") {
        mark(
          msg.message?.includes("TTS") ? "TTS completed" : "Interviewer",
          "FAIL",
        );
        logDiag("backend_error", { message: msg.message });
        setStartupError(msg.message || "Interviewer AI error occurred.");
      } else if (msg.type === "ai_audio_chunk") {
        const key = msg.generation_id + ":" + msg.seq;
        if (seen.has(key)) return;
        seen.add(key);
        const turnId = Number(msg.turn_id ?? 0);
        if (turnId < activeTurnIdRef.current) return;
        if (turnId > activeTurnIdRef.current) {
          stopAllPlayback();
          captionSyncRef.current.reset(
            String(msg.generationId || ""),
            msg.questionId || turnId,
          );
          activeTurnIdRef.current = turnId;
        }

        if (msg.seq === 0) {
          complete = false;
          failed = false;
          completeText = "";
          generation = msg.generation_id;
          received = 0;
        }
        mark("Chunks received", String(++received));
        if (msg.progress) setProgress(msg.progress);
        if (!firstAudioReceivedRef.current) {
          firstAudioReceivedRef.current = true;
          setStartupError(null);
          logDiag("first_audio_chunk", {
            questionId: msg.questionId,
            seq: msg.seq,
          });
        }

        const audioCtx = audioCtxRef.current;
        try {
          if (!audioCtx) throw new Error("Missing AudioContext");
          const bytes = binary
            ? new Uint8Array(ev.data)
            : Uint8Array.from(atob(msg.audio_base64), (c) => c.charCodeAt(0));
          if (
            bytes.byteLength <= 44 ||
            (binary && bytes.byteLength !== msg.audio_bytes)
          )
            throw new Error("Invalid WAV frame length");
          const view = new DataView(bytes.buffer);
          const sr = view.getUint32(24, true) || 24000;
          const numSamples = Math.floor((bytes.byteLength - 44) / 2);
          const buf = audioCtx.createBuffer(1, numSamples, sr);
          const ch = buf.getChannelData(0);
          for (let i = 0; i < numSamples; i++)
            ch[i] = view.getInt16(44 + i * 2, true) / 32768.0;

          const srcNode = audioCtx.createBufferSource();
          srcNode.buffer = buf;
          const meter = audioCtx.createAnalyser();
          meter.fftSize = 256;
          srcNode.connect(meter);
          meter.connect(audioCtx.destination);
          const samples = new Uint8Array(meter.fftSize);
          function pulse() {
            if (!activeSourcesRef.current.has(srcNode)) {
              meter.disconnect();
              if (avatar.current && !activeSourcesRef.current.size)
                avatar.current.style.transform = "";
              return;
            }
            meter.getByteTimeDomainData(samples);
            if (avatar.current && audioCtx && audioCtx.currentTime >= startAt)
              avatar.current.style.transform =
                "scale(" +
                (1 + Math.min(0.22, (Math.max(...samples) - 128) / 380)) +
                ")";
            requestAnimationFrame(pulse);
          }
          requestAnimationFrame(pulse);
          const startAt = Math.max(
            audioCtx.currentTime,
            nextPlayTimeRef.current,
          );
          nextPlayTimeRef.current = startAt + buf.duration;
          activeSourcesRef.current.add(srcNode);

          srcNode.onended = () => {
            activeSourcesRef.current.delete(srcNode);
            finishPlayback();
          };
          srcNode.start(startAt);
          const started = () => {
            if (audioCtx.state !== "running") return;
            audioCtx.removeEventListener("statechange", started);
            if (msg.seq === 0) {
              const elapsed =
                performance.now() - (lastSpeech.current || openedAt);
              performance.measure("studio-question-playback", {
                start: performance.now() - elapsed,
                end: performance.now(),
              });
              lastSpeech.current = 0;
            }
            setTimerStarted(true);
            mark("Playback started");
          };
          audioCtx.addEventListener("statechange", started);
          started();

          // Captions follow audio clock without ever blocking playback
          try {
            captionSyncRef.current.scheduleChunk({
              sessionId: Number(msg.sessionId || interviewId),
              questionId: Number(msg.questionId || turnId),
              generationId: String(msg.generationId || ""),
              chunkId: String(msg.chunkId || `${turnId}:${msg.seq}`),
              seq: Number(msg.seq || 0),
              text: String(msg.text || ""),
              audioDuration: Number(msg.audioDuration || buf.duration),
              wordTimings: msg.wordTimings || [],
              startAudioTime: startAt,
            });
          } catch {
            logDiag("caption_timing_unavailable");
          }
        } catch (err) {
          mark("Playback started", "FAIL");
          failed = true;
          setStartupError("Audio playback: " + String(err));
          complete = false;
          generation = "";
          logDiag("audio_decode_error", { err: String(err) });
          stopAllPlayback();
        }
      } else if (
        msg.type === "ai_complete" &&
        msg.generation_id === generation
      ) {
        mark("TTS completed");
        mark("Audio bytes", String(msg.audio_bytes));
        mark("Chunks transmitted", String(msg.chunks));
        completeText = msg.question_text || "";
        complete = !failed;
        failed = false;
        finishPlayback();
        if (msg.progress) setProgress(msg.progress);
      }
    };
  }, [interviewId, logDiag, stopAllPlayback, mark]);

  // Single authoritative initialization effect (stable deps prevent StrictMode teardown races)
  useEffect(() => {
    let mounted = true;
    if (localStorage.getItem("interviewDiagnostics") === "1")
      setDiagnostics(true);
    intentionalEndRef.current = false;

    if (!document.fullscreenElement) {
      setNeedsFullscreenEntry(true);
    }

    backendFetch(`${API_BASE}/api/v1/interviews/${interviewId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: AIInterviewItem | null) => {
        if (!mounted) return;
        if (!data) return mark("Session created", "FAIL");
        mark("Session created");
        setInterview(data);
        focusModeRef.current = data.focus_mode;
        if (!firstAudioReceivedRef.current) setProgress(data.progress);
        elapsedRef.current = data.progress?.elapsed_seconds || 0;
        setRemainingSec(
          data.progress?.remaining_seconds ?? data.duration_minutes * 60,
        );
      })
      .catch((err) => mark("Session created", "FAIL " + String(err)));

    if (interviewMediaBridge.screenStream) {
      const sTrack = interviewMediaBridge.screenStream.getVideoTracks()[0];
      if (sTrack && sTrack.readyState === "live") {
        setScreenActive(true);
        sTrack.onended = () => {
          setScreenActive(false);
          setScreenWarning(true);
          setPaused(true);
          wsRef.current?.send(JSON.stringify({ type: "pause" }));
          recordFocusEvent(
            "screen_share_stopped",
            "Candidate stopped screen sharing.",
            true,
          );
        };
      }
    }

    const prepareAudio = () => {
      const ctx =
        audioCtxRef.current ??
        interviewMediaBridge.playbackContext ??
        new AudioContext();
      interviewMediaBridge.playbackContext = null;
      audioCtxRef.current = ctx;
      ctx.onstatechange = () => setContextState(ctx.state);
      setContextState(ctx.state);
      if (ctx.state === "suspended") void ctx.resume().catch(console.error);
      captionSyncRef.current.bind(ctx, (text) => {
        if (text) {
          setDisplayedQuestion(text);
          mark("Captions started");
        }
      });
      return ctx;
    };
    const initAudioAndWs = async () => {
      try {
        // Let Strict Mode dispose its probe effect before consuming the live tracks.
        await Promise.resolve();
        if (!mounted) return;
        const verified = interviewMediaBridge.verifiedStream;
        interviewMediaBridge.verifiedStream = null;
        const live = verified
          ?.getAudioTracks()
          .some((track) => track.readyState === "live");
        if (!live) verified?.getTracks().forEach((track) => track.stop());
        const stream =
          verified && live
            ? verified
            : await navigator.mediaDevices.getUserMedia({
                video: interviewMediaBridge.cameraEnabled
                  ? interviewMediaBridge.selectedCameraId !== "default"
                    ? {
                        deviceId: {
                          exact: interviewMediaBridge.selectedCameraId,
                        },
                      }
                    : true
                  : false,
                audio: {
                  deviceId:
                    interviewMediaBridge.selectedMicId !== "default"
                      ? { exact: interviewMediaBridge.selectedMicId }
                      : undefined,
                  echoCancellation: true,
                  noiseSuppression: true,
                  autoGainControl: true,
                  channelCount: 1,
                },
              });
        if (!mounted) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        mediaStreamRef.current = stream;
        audioSessionManager.registerMicStream(stream);

        const vTrack = stream.getVideoTracks()[0];
        if (vTrack) {
          setCamActive(true);
          if (videoRef.current) {
            videoRef.current.srcObject = new MediaStream([vTrack]);
            void videoRef.current.play().catch(() => setCamActive(false));
          }
          vTrack.onended = () => {
            setCamActive(false);
            recordFocusEvent(
              "camera_disconnected",
              "Camera track ended.",
              false,
            );
          };
        }

        const audioCtx = prepareAudio();

        stream.getAudioTracks()[0]?.addEventListener("ended", () => {
          if (mounted && !intentionalEndRef.current) {
            setMuted(true);
            setTimerStarted(false);
            setStartupError(
              "Microphone disconnected. Reconnect the device and reload to continue.",
            );
            wsRef.current?.send(JSON.stringify({ type: "mute" }));
          }
        });
        const src = audioCtx.createMediaStreamSource(
          new MediaStream(stream.getAudioTracks()),
        );
        await audioCtx.audioWorklet.addModule("/audio-processor.js");
        if (!mounted) return;
        const worklet = new AudioWorkletNode(
          audioCtx,
          "flexspeak-audio-processor",
        );
        workletRef.current = worklet;
        audioSessionManager.registerWorklet(worklet);
        const silent = audioCtx.createGain();
        silent.gain.value = 0;

        worklet.port.onmessage = (e) => {
          const { pcm16, rawRms } = e.data as {
            pcm16: ArrayBuffer;
            rawRms: number;
          };
          if (activeSourcesRef.current.size) return;
          if (rawRms > 0.025) lastSpeech.current = performance.now();
          setMicLevel(Math.min(1, rawRms * 15));
          if (wsRef.current?.readyState === WebSocket.OPEN) {
            wsRef.current.send(pcm16);
          }
        };
        src.connect(worklet);
        worklet.connect(silent);
        silent.connect(audioCtx.destination);
      } catch (err) {
        if (!mounted) return;
        mark("Candidate listening", "FAIL " + String(err));
        prepareAudio();
      }

      if (mounted) {
        connectInterviewWebSocket();
      }
    };

    initAudioAndWs();

    return () => {
      mounted = false;
      if (audioCtxRef.current || mediaStreamRef.current || wsRef.current)
        void cleanupAllMedia();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interviewId]);

  // Countdown starts ONLY after first question audio starts playing
  useEffect(() => {
    if (!timerStarted || paused) return;
    const t = setInterval(() => {
      elapsedRef.current += 1;
      setRemainingSec((r) => Math.max(0, r - 1));
      if (
        elapsedRef.current % 10 === 0 &&
        wsRef.current?.readyState === WebSocket.OPEN
      ) {
        wsRef.current.send(
          JSON.stringify({
            type: "sync_timer",
            elapsed_seconds: elapsedRef.current,
          }),
        );
      }
    }, 1000);
    return () => clearInterval(t);
  }, [paused, timerStarted]);

  // Native Fullscreen monitoring (fullscreenchange + fullscreenerror + visibilitychange)
  useEffect(() => {
    const onFsChange = () => {
      const fs = Boolean(document.fullscreenElement);
      if (fs) {
        setNeedsFullscreenEntry(false);
        setFullscreenError(null);
      } else if (
        !intentionalEndRef.current &&
        focusModeRef.current === "strict"
      ) {
        setFocusWarning(
          "Interview paused. Please return to fullscreen to continue your interview.",
        );
        setPaused(true);
        wsRef.current?.send(JSON.stringify({ type: "pause" }));
        recordFocusEvent(
          "fullscreen_exit",
          "Exited fullscreen during strict interview.",
          true,
        );
      }
    };
    const onFsError = () => {
      setFullscreenError(
        "Browser blocked fullscreen request. Please click Enter Fullscreen again.",
      );
    };
    const onVisChange = () => {
      if (
        document.hidden &&
        !intentionalEndRef.current &&
        focusModeRef.current === "strict"
      ) {
        setFocusWarning(
          "Interview paused. Please return to fullscreen to continue your interview.",
        );
        setPaused(true);
        wsRef.current?.send(JSON.stringify({ type: "pause" }));
        recordFocusEvent(
          "tab_switch",
          "Switched browser tab during strict interview.",
          true,
        );
      }
    };
    document.addEventListener("fullscreenchange", onFsChange);
    document.addEventListener("fullscreenerror", onFsError);
    document.addEventListener("visibilitychange", onVisChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      document.removeEventListener("fullscreenerror", onFsError);
      document.removeEventListener("visibilitychange", onVisChange);
    };
  }, [recordFocusEvent]);

  const enterFullscreenExplicitly = async () => {
    setFullscreenError(null);
    if (audioCtxRef.current?.state === "suspended") {
      await audioCtxRef.current.resume().catch(() => {});
    }
    try {
      if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
      setNeedsFullscreenEntry(false);
    } catch {
      setFullscreenError(
        "Could not enter fullscreen automatically. Please allow fullscreen in your browser.",
      );
    }
  };

  const stopAndDownloadRecording = useCallback(async () => {
    const rec = recorderRef.current;
    if (!rec || rec.state === "inactive") return;
    await new Promise<void>((resolve) => {
      rec.onstop = () => resolve();
      try {
        rec.stop();
      } catch {
        resolve();
      }
    });
    setIsRecording(false);
    if (recordedChunksRef.current.length > 0) {
      const blob = new Blob(recordedChunksRef.current, { type: rec.mimeType || "video/webm" });
      if (recordingUrlRef.current) URL.revokeObjectURL(recordingUrlRef.current);
      const url = URL.createObjectURL(blob);
      recordingUrlRef.current = url;
      const a = document.createElement("a");
      a.href = url;
      a.download = `speakpro-interview-${interviewId}.webm`;
      a.click();
    }
    recorderRef.current = null;
  }, [interviewId]);

  const toggleRecording = useCallback(() => {
    if (isRecording) {
      void stopAndDownloadRecording();
      return;
    }
    const stream = mediaStreamRef.current;
    if (!stream || typeof MediaRecorder === "undefined") return;
    try {
      recordedChunksRef.current = [];
      const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
        ? "video/webm;codecs=vp8,opus"
        : MediaRecorder.isTypeSupported("video/webm")
          ? "video/webm"
          : "";
      const rec = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      rec.start(1000);
      recorderRef.current = rec;
      setIsRecording(true);
    } catch {
      setIsRecording(false);
    }
  }, [isRecording, stopAndDownloadRecording]);

  const handleEndInterview = async () => {
    if (intentionalEndRef.current) return;
    setTimerStarted(false);
    setStatusLabel("Saving recording & preparing practice feedback…");
    if (isRecording) {
      await stopAndDownloadRecording();
    }
    await cleanupAllMedia();
    await backendFetch(
      `${API_BASE}/api/v1/interviews/${interviewId}/complete?elapsed_seconds=${elapsedRef.current}`,
      { method: "POST" },
    );
    router.push(`/ai-interview/result/${interviewId}`);
  };

  const handleReshareScreen = async () => {
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      interviewMediaBridge.screenStream = displayStream;
      setScreenActive(true);
      setScreenWarning(false);
      setPaused(false);
      wsRef.current?.send(JSON.stringify({ type: "resume" }));
      displayStream.getVideoTracks()[0].onended = () => {
        setScreenActive(false);
        setScreenWarning(true);
        setPaused(true);
        wsRef.current?.send(JSON.stringify({ type: "pause" }));
      };
    } catch {
      // keep paused
    }
  };

  const generateNewChallenge = async (lang = codingLang) => {
    setGeneratingChallenge(true);
    setCodeReview(null);
    try {
      const res = await backendFetch(
        `${API_BASE}/api/v1/interviews/${interviewId}/coding/generate?language=${lang}`,
        { method: "POST" },
      );
      if (res.ok) {
        const ch = await res.json();
        setChallenge(ch);
        setCodeValue(ch.starter_code || "");
      }
    } finally {
      setGeneratingChallenge(false);
    }
  };

  const openCodingChallenge = async () => {
    setCodingOpen(true);
    if (!challenge) {
      await generateNewChallenge(codingLang);
    }
  };

  const submitCode = async () => {
    setSubmittingCode(true);
    try {
      const res = await backendFetch(
        `${API_BASE}/api/v1/interviews/${interviewId}/coding/submit`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: codeValue, language: codingLang }),
        },
      );
      if (res.ok) setCodeReview(await res.json());
    } finally {
      setSubmittingCode(false);
    }
  };

  const fmtTime = (s: number) =>
    `${Math.floor(s / 60)
      .toString()
      .padStart(2, "0")}:${(s % 60).toString().padStart(2, "0")}`;
  const isTechnicalRole = (interview?.interview_type || "")
    .toLowerCase()
    .match(/tech|full|front|back|devops|ai|system/);

  return (
    <div className="h-screen w-screen flex flex-col bg-background text-foreground overflow-hidden">
      {/* Top Header */}
      <header className="h-16 shrink-0 px-5 border-b border-violet-500/20 bg-[#0b0f26]/95 backdrop-blur flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="shrink-0">
            <BrandLogo onDark size="sm" />
          </div>
          <div className="h-6 w-px bg-white/10 hidden sm:block" />
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white truncate">
              {interview?.interview_type || "AI Interview"}
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              {interview?.target_role || "Role"}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 text-xs shrink-0">
          <button
            type="button"
            onClick={toggleRecording}
            title="Toggle local full-interview recording (saved privately to your computer)"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-semibold transition border ${
              isRecording
                ? "bg-rose-500/20 border-rose-500/50 text-rose-300"
                : "bg-white/5 border-white/10 text-slate-300 hover:bg-white/10"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                isRecording ? "bg-rose-500 animate-pulse" : "bg-slate-400"
              }`}
            />
            {isRecording ? "REC" : "Record"}
          </button>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-500/15 text-rose-400 font-medium">
            <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" />{" "}
            {connected ? "LIVE" : "OFFLINE"}
          </span>
          <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-white/10 text-slate-200">
            <Wifi className="h-3 w-3 text-emerald-400" />{" "}
            {connected ? "Connected" : "Disconnected"}
          </span>
          <span className="px-3 py-1 rounded-full bg-violet-500/20 text-violet-200 font-mono font-semibold">
            {fmtTime(remainingSec)}
          </span>
          <span className="px-2.5 py-1 rounded-full bg-white/10 text-white font-semibold">
            {progress?.progress_percent ?? 0}%
          </span>
        </div>
      </header>

      {/* Native Browser Fullscreen Prompt (Eliminates Windows Taskbar Visibility) */}
      {needsFullscreenEntry && !focusWarning && !screenWarning && (
        <div className="fixed inset-0 z-40 bg-black/75 backdrop-blur-sm flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-indigo-500/40 bg-card p-6 space-y-4 text-center shadow-2xl">
            <Maximize className="h-10 w-10 text-indigo-400 mx-auto" />
            <h2 className="text-lg font-bold">
              Enter Fullscreen Interview Mode
            </h2>
            <p className="text-sm text-muted-foreground">
              Click below to activate native fullscreen (hides the taskbar and
              enables browser audio playback).
            </p>
            {fullscreenError && (
              <p className="text-xs text-rose-400">{fullscreenError}</p>
            )}
            <div className="flex gap-3 justify-center pt-1">
              <button
                type="button"
                onClick={enterFullscreenExplicitly}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
              >
                Enter Fullscreen &amp; Start Audio
              </button>
              {interview?.focus_mode !== "strict" && (
                <button
                  type="button"
                  onClick={async () => {
                    if (audioCtxRef.current?.state === "suspended") {
                      await audioCtxRef.current.resume().catch(() => {});
                    }
                    setNeedsFullscreenEntry(false);
                  }}
                  className="px-4 py-2.5 rounded-xl border border-border text-xs font-medium hover:bg-muted"
                >
                  Continue in Window
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Strict Mode Focus / Screen Share Overlays */}
      {(focusWarning || screenWarning) && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-amber-500/40 bg-card p-6 space-y-4 text-center">
            <AlertTriangle className="h-10 w-10 text-amber-400 mx-auto" />
            <h2 className="text-lg font-bold">
              {screenWarning ? "Screen Sharing Stopped" : "Interview Paused"}
            </h2>
            <p className="text-sm text-muted-foreground">
              {screenWarning
                ? "Screen sharing stopped. Please share your screen again to resume from the same question."
                : focusWarning}
            </p>
            <div className="flex gap-3 justify-center pt-2">
              {screenWarning ? (
                <button
                  onClick={handleReshareScreen}
                  className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
                >
                  Share Screen &amp; Resume
                </button>
              ) : (
                <button
                  onClick={async () => {
                    await enterFullscreenExplicitly();
                    setFocusWarning(null);
                    setPaused(false);
                    wsRef.current?.send(JSON.stringify({ type: "resume" }));
                  }}
                  className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
                >
                  Return to Fullscreen &amp; Resume
                </button>
              )}
              <button
                onClick={handleEndInterview}
                className="px-4 py-2 rounded-xl border border-rose-500/40 text-rose-400 text-xs font-semibold"
              >
                End Interview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Startup Error / Recovery Banner */}
      {contextState === "suspended" && (
        <button
          onClick={() =>
            audioCtxRef.current
              ?.resume()
              .catch((err) => setStartupError(String(err)))
          }
        >
          Enable Audio
        </button>
      )}
      {diagnostics && (
        <details className="absolute bottom-16 right-3 z-50 bg-black text-white text-xs p-2">
          <summary>Interview diagnostics</summary>
          {[
            "Session created",
            "WebSocket connected",
            "Session initialized",
            "Opening question created",
            "TTS started",
            "TTS completed",
            "Audio bytes",
            "Chunks transmitted",
            "Chunks received",
            "Playback started",
            "Captions started",
            "Candidate listening",
          ].map((key) => (
            <div key={key}>
              {key} {timeline[key] ?? "pending"}
            </div>
          ))}
          <div>AudioContext {contextState}</div>
          {startupError && <div>FAIL {startupError}</div>}
        </details>
      )}
      {startupError && (
        <div className="px-5 py-2.5 bg-rose-500/10 border-b border-rose-500/30 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="text-rose-400 font-medium">{startupError}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setStartupError(null);
                wsRef.current?.send(JSON.stringify({ type: "retry_question" }));
              }}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-indigo-600 text-white font-semibold"
            >
              <RefreshCw className="h-3 w-3" /> Retry Question
            </button>
            <button
              type="button"
              onClick={connectInterviewWebSocket}
              className="px-3 py-1 rounded-lg border border-border hover:bg-muted font-medium"
            >
              Reconnect
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 overflow-y-auto">
        {/* Center Interview Stage */}
        <div className="lg:col-span-8 rounded-2xl border border-border bg-card p-6 flex flex-col justify-between overflow-y-auto">
          {!codingOpen ? (
            <>
              <div className="flex items-center justify-between text-xs">
                <span
                  className={`px-3 py-1 rounded-full font-medium ${
                    interviewState === "AI_SPEAKING"
                      ? "bg-emerald-500/15 text-emerald-400"
                      : interviewState === "ANALYZING_ANSWER" ||
                          interviewState === "GENERATING_FIRST_QUESTION" ||
                          interviewState === "GENERATING_NEXT_QUESTION"
                        ? "bg-amber-500/15 text-amber-400"
                        : "bg-indigo-500/15 text-indigo-400"
                  }`}
                >
                  {statusLabel}
                </span>
                <label className="flex items-center gap-1.5 text-muted-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showCaptions}
                    onChange={(e) => setShowCaptions(e.target.checked)}
                  />
                  Live Captions
                </label>
              </div>

              <div className="my-auto py-8 flex flex-col items-center text-center space-y-7 max-w-2xl mx-auto">
                <div
                  ref={avatar}
                  className={`h-32 w-32 rounded-full flex items-center justify-center shadow-2xl transition-transform duration-150 ${
                    interviewState === "AI_SPEAKING"
                      ? "scale-110 bg-gradient-to-br from-emerald-400 to-teal-600 shadow-emerald-500/25"
                      : interviewState === "ANALYZING_ANSWER" ||
                          interviewState === "GENERATING_FIRST_QUESTION" ||
                          interviewState === "GENERATING_NEXT_QUESTION"
                        ? "bg-gradient-to-br from-amber-400 to-orange-500 shadow-amber-500/25"
                        : "bg-gradient-to-br from-indigo-500 to-violet-600 shadow-indigo-500/25"
                  }`}
                >
                  <Volume2 className="h-12 w-12 text-white" />
                </div>

                <div className="space-y-3">
                  <div className="text-xs uppercase tracking-wider text-indigo-400 font-semibold">
                    {progress?.current_section_name || "Introduction"}
                  </div>
                  {showCaptions && (
                    <p className="text-xl md:text-2xl font-medium leading-relaxed text-foreground">
                      {displayedQuestion}
                    </p>
                  )}
                </div>

                <div className="flex flex-col items-center gap-1.5">
                  <div className="w-56 h-2 bg-muted rounded-full overflow-hidden">
                    <div
                      className="h-full bg-indigo-500 transition-all duration-75"
                      style={{ width: `${Math.round(micLevel * 100)}%` }}
                    />
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    {interviewState === "AI_SPEAKING"
                      ? "Alex is speaking"
                      : !timerStarted
                        ? "Initializing audio..."
                        : micLevel > 0.08
                          ? "Voice detected"
                          : "Speak naturally when ready"}
                  </span>
                </div>
              </div>

              <div className="h-2" />
            </>
          ) : (
            <div className="flex flex-col h-full min-h-0 gap-3 p-1">
              {/* Coding Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-violet-600/25 text-violet-300">
                    <Code2 className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-bold text-white">
                      {challenge?.title || (generatingChallenge ? "Generating technical question…" : "Coding Challenge")}
                    </h2>
                    <span className="text-[10px] text-slate-400">
                      Write your solution below and verify with AI
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={codingLang}
                    onChange={(e) => {
                      const nextLang = e.target.value;
                      setCodingLang(nextLang);
                      void generateNewChallenge(nextLang);
                    }}
                    className="rounded-lg border border-white/15 bg-[#0b0f26] px-2.5 py-1.5 text-xs text-white outline-none"
                  >
                    <option value="javascript">JavaScript</option>
                    <option value="typescript">TypeScript</option>
                    <option value="python">Python</option>
                    <option value="java">Java</option>
                  </select>
                  <button
                    type="button"
                    disabled={generatingChallenge}
                    onClick={() => void generateNewChallenge(codingLang)}
                    className="inline-flex items-center gap-1 rounded-lg border border-violet-400/35 bg-violet-500/15 px-2.5 py-1.5 text-xs font-semibold text-violet-200 hover:bg-violet-500/25 disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {generatingChallenge ? "Generating…" : "New Question"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCodingOpen(false)}
                    className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10"
                  >
                    Back to Interview
                  </button>
                </div>
              </div>

              {/* Problem Description Card */}
              <div className="max-h-28 overflow-auto rounded-xl border border-violet-500/20 bg-[#0d122c]/80 p-3 text-xs leading-relaxed text-slate-300">
                {generatingChallenge
                  ? "Asking AI to write a tailored technical coding question…"
                  : challenge?.description || "Click 'New Question' to generate a coding problem."}
              </div>

              {/* Spacious Code Editor */}
              <textarea
                value={codeValue}
                onChange={(e) => setCodeValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Tab") {
                    e.preventDefault();
                    const el = e.currentTarget;
                    const start = el.selectionStart;
                    const end = el.selectionEnd;
                    const next = `${codeValue.slice(0, start)}  ${codeValue.slice(end)}`;
                    setCodeValue(next);
                    requestAnimationFrame(() => {
                      el.selectionStart = el.selectionEnd = start + 2;
                    });
                  }
                }}
                spellCheck={false}
                placeholder="// Write your solution here..."
                className="flex-1 min-h-[200px] w-full resize-none rounded-xl border border-violet-500/25 bg-[#060a1b] p-4 font-mono text-xs leading-6 text-emerald-300 outline-none focus:border-violet-400"
              />

              {/* AI Verification Output Card */}
              {codeReview?.result && (
                <div className="max-h-36 overflow-auto rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2 font-bold text-emerald-300">
                    <span>AI Verification Feedback</span>
                    {codeReview.result.review?.score != null && (
                      <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 font-mono text-[11px]">
                        Score: {codeReview.result.review.score}%
                      </span>
                    )}
                  </div>
                  <p className="text-slate-200 leading-relaxed">
                    {codeReview.result.review?.summary ||
                      codeReview.result.review?.feedback ||
                      "Solution reviewed by AI."}
                  </p>
                  {codeReview.result.execution?.executed && (
                    <p className="font-mono text-[11px] text-sky-300">
                      Sandbox: {codeReview.result.execution.stdout || codeReview.result.execution.stderr || "Executed cleanly"}
                    </p>
                  )}
                </div>
              )}

              {/* Submit Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="text-[11px] text-slate-400">
                  Python executes in a local sandbox; all languages receive AI verification.
                </span>
                <button
                  type="button"
                  disabled={submittingCode || !codeValue.trim()}
                  onClick={submitCode}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 px-5 py-2.5 text-xs font-semibold text-white shadow-[0_0_18px_rgba(16,185,129,0.4)] hover:brightness-110 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {submittingCode ? "Verifying with AI…" : "Submit & Verify with AI"}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right Side: Candidate Video + 6-Section Progress */}
        <div className="lg:col-span-4 flex flex-col gap-3 lg:min-h-0 lg:overflow-y-auto">
          <div className="rounded-2xl border border-border bg-card p-4 space-y-3">
            <div className="aspect-video max-h-[25vh] rounded-xl bg-black/80 overflow-hidden border border-border relative flex items-center justify-center">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />
              {!camActive && (
                <span className="text-xs text-muted-foreground">
                  Camera Off
                </span>
              )}
              <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/60 text-white text-[11px]">
                {interview?.candidate_name || "Candidate"}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5 text-[10px]">
              <div
                className={`px-2 py-1 rounded border text-center ${!muted ? "border-emerald-500/30 text-emerald-400" : "border-rose-500/30 text-rose-400"}`}
              >
                <Mic className="h-3 w-3 inline mr-1" />{" "}
                {muted ? "Muted" : "Mic On"}
              </div>
              <div
                className={`px-2 py-1 rounded border text-center ${camActive ? "border-emerald-500/30 text-emerald-400" : "border-border text-muted-foreground"}`}
              >
                <Camera className="h-3 w-3 inline mr-1" />{" "}
                {camActive ? "Cam On" : "Cam Off"}
              </div>
              <div
                className={`px-2 py-1 rounded border text-center ${screenActive ? "border-emerald-500/30 text-emerald-400" : "border-border text-muted-foreground"}`}
              >
                <Monitor className="h-3 w-3 inline mr-1" />{" "}
                {screenActive ? "Shared" : "No Share"}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-card p-4 space-y-2.5 flex-1">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span>Interview Sections</span>
              <span className="text-indigo-400">
                Section {(progress?.current_section_index ?? 0) + 1} of{" "}
                {progress?.total_sections ?? 6}
              </span>
            </div>
            <div className="space-y-1.5">
              {(progress?.sections || []).map((sec) => {
                const done = sec.state === "Completed";
                const active = sec.state === "In Progress";
                return (
                  <div
                    key={sec.index}
                    className={`px-3 py-2 rounded-lg border text-xs flex items-center justify-between ${
                      done
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                        : active
                          ? "border-indigo-500/40 bg-indigo-500/15 text-indigo-300 font-semibold"
                          : "border-border text-muted-foreground"
                    }`}
                  >
                    <span className="truncate">
                      {sec.index + 1}. {sec.name} · {sec.state}
                    </span>
                    {done && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Controls */}
      <footer className="h-16 shrink-0 px-5 border-t border-border bg-card flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span>
            {progress?.core_questions_asked ?? 0} of{" "}
            {progress?.total_core_questions ?? 12} core questions completed
          </span>
          <div className="w-32 h-1.5 rounded-full bg-muted overflow-hidden">
            <div
              className="h-full bg-indigo-500"
              style={{ width: `${progress?.progress_percent ?? 0}%` }}
            />
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              const next = !muted;
              setMuted(next);
              wsRef.current?.send(
                JSON.stringify({ type: next ? "mute" : "unmute" }),
              );
            }}
            aria-label={muted ? "Unmute microphone" : "Mute microphone"}
            className={`p-2.5 rounded-xl border ${muted ? "border-rose-500 text-rose-400 bg-rose-500/10" : "border-border hover:bg-muted"}`}
          >
            {muted ? (
              <MicOff className="h-4 w-4" />
            ) : (
              <Mic className="h-4 w-4" />
            )}
          </button>
          {isTechnicalRole && (
            <button
              type="button"
              onClick={openCodingChallenge}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-indigo-500/40 text-indigo-400 text-xs hover:bg-indigo-500/10"
            >
              <Code2 className="h-3.5 w-3.5" /> Coding
            </button>
          )}
          <button
            type="button"
            onClick={handleEndInterview}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold"
          >
            <PhoneOff className="h-3.5 w-3.5" /> End Interview
          </button>
        </div>
      </footer>
    </div>
  );
}
