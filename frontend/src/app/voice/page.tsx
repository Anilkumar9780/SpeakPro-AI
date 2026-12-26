"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronDown,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Phone,
  PhoneOff,
  Volume2,
  X,
} from "lucide-react";
import { WS_BASE } from "@/lib/api";
import { audioSessionManager } from "@/lib/audioSessionManager";
import { useAppStore } from "@/store/useAppStore";

type CallState =
  | "idle"
  | "connecting"
  | "initializing"
  | "connected"
  | "listening"
  | "user_speaking"
  | "thinking"
  | "speaking"
  | "interrupted"
  | "muted"
  | "reconnecting"
  | "error"
  | "ended";

type CorrectionMode = "conversation" | "instant" | "strict";

interface CallPreferences {
  mode: string;
  topic: string;
  correctionMode: CorrectionMode;
  aiVoice: string;
  showHindi: boolean;
  speakingSpeed: number;
  silenceMs: number;
}

const PREFS_STORAGE_KEY = "speakpro_voice_call_prefs";

const CONVERSATION_STYLES = [
  { value: "friendly", label: "Friendly Conversation" },
  { value: "professional", label: "Professional Conversation" },
  { value: "interview", label: "Job Interview Practice" },
  { value: "teacher", label: "English Teacher" },
  { value: "random", label: "Random Topic" },
];

const COACHING_MODES: Array<{ value: CorrectionMode; label: string }> = [
  { value: "conversation", label: "Natural Conversation" },
  { value: "instant", label: "Instant Correction" },
  { value: "strict", label: "Personal Teacher" },
];

const AI_VOICES = [
  { value: "af_heart", label: "Heart (Warm Female)" },
  { value: "af_bella", label: "Bella" },
  { value: "af_nicole", label: "Nicole" },
  { value: "am_adam", label: "Adam" },
  { value: "am_michael", label: "Michael" },
];

const TOPIC_GROUPS = {
  General: ["Daily Life", "Family", "Friendship", "Hobbies", "Childhood", "Personal Experiences"],
  Entertainment: ["Movies", "Music", "Cricket", "Football", "Gaming", "Social Media"],
  "Travel and lifestyle": ["Travel", "Food", "Fitness", "Fashion", "Culture", "Shopping"],
  "Business and career": ["Entrepreneurship", "Startup Ideas", "Marketing", "Freelancing", "Leadership", "Workplace Communication", "Job Interviews"],
  Technology: ["Artificial Intelligence", "Software Development", "Cybersecurity", "Robotics", "Future Technology"],
  Knowledge: ["Science", "Space", "History", "Geography", "Education", "Environment", "Psychology"],
  "Personal development": ["Confidence", "Communication", "Motivation", "Productivity", "Time Management", "Public Speaking"],
  Other: ["Random Interesting Topic", "Free Conversation", "Custom Topic"],
};

function estimateWavDurationSec(wavBase64: string): number {
  try {
    const bin = atob(wavBase64);
    if (bin.length <= 44) return 0;
    const view = new DataView(new Uint8Array([...bin].map((c) => c.charCodeAt(0))).buffer);
    const sampleRate = view.getUint32(24, true) || 24000;
    const numSamples = Math.floor((bin.length - 44) / 2);
    return Math.max(0.25, numSamples / sampleRate);
  } catch {
    return 1.5;
  }
}

function getStatusLabel(callState: CallState, muted: boolean): string {
  if (muted) return "Muted";
  switch (callState) {
    case "connecting":
    case "initializing":
    case "reconnecting":
      return "Connecting...";
    case "speaking":
      return "Alex is speaking";
    case "thinking":
      return "Thinking...";
    case "error":
      return "Connection issue";
    case "listening":
    case "connected":
    case "user_speaking":
    case "interrupted":
    default:
      return "Listening...";
  }
}

export default function VoiceCoachPage() {
  const { settings } = useAppStore();

  // Preferences (loaded from localStorage / app settings)
  const [mode, setMode] = useState("friendly");
  const [topic, setTopic] = useState("Free Conversation");
  const [activeTopic, setActiveTopic] = useState("");
  const [topicOpen, setTopicOpen] = useState(false);
  const [topicQuery, setTopicQuery] = useState("");
  const topicInput = useRef<HTMLInputElement>(null);
  const [correctionMode, setCorrectionMode] = useState<CorrectionMode>("conversation");
  const [aiVoice, setAiVoice] = useState("af_heart");
  const [showHindi, setShowHindi] = useState(true);
  const [speakingSpeed, setSpeakingSpeed] = useState(1.0);
  const [silenceMs, setSilenceMs] = useState(900);

  // Modal state
  const [setupOpen, setSetupOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Call state
  const [callActive, setCallActive] = useState(false);
  const [muted, setMuted] = useState(false);
  const [callState, setCallState] = useState<CallState>("idle");
  const [fullScreen, setFullScreen] = useState(false);
  const [durationSec, setDurationSec] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Synchronized AI speech caption (never shown before playback starts)
  const [captionText, setCaptionText] = useState("");

  // Internal audio/session refs
  const wsRef = useRef<WebSocket | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const silentGainRef = useRef<GainNode | null>(null);
  const fallbackProcRef = useRef<ScriptProcessorNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const activeTurnIdRef = useRef<number>(0);
  const callActiveRef = useRef(false);
  const startingCallRef = useRef(false);
  const lastFrameSeqRef = useRef<number>(0);
  const intentionalCloseRef = useRef(false);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isPlayingQueueRef = useRef(false);

  // Caption sync refs
  const completedTurn = useRef<number | null>(null);
  const drainedTurn = useRef<number | null>(null);
  const pendingCaptionRef = useRef<string>("");
  const shownWordsCountRef = useRef<number>(0);
  const captionTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const estimatedAudioEndRef = useRef<number>(0);

  // Load saved preferences once
  useEffect(() => {
    try {
      const raw = localStorage.getItem(PREFS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<CallPreferences>;
        if (parsed.mode) setMode(parsed.mode);
        if (parsed.topic) setTopic(parsed.topic);
        if (parsed.correctionMode) setCorrectionMode(parsed.correctionMode);
        if (parsed.aiVoice) setAiVoice(parsed.aiVoice);
        if (typeof parsed.showHindi === "boolean") setShowHindi(parsed.showHindi);
        if (typeof parsed.speakingSpeed === "number") setSpeakingSpeed(parsed.speakingSpeed);
        if (typeof parsed.silenceMs === "number") setSilenceMs(parsed.silenceMs);
        return;
      }
    } catch {
      // ignore invalid stored prefs
    }
    if (settings) {
      setShowHindi(settings.show_hindi_explanations ?? true);
      setSpeakingSpeed(settings.ai_speaking_speed ?? 1.0);
      setSilenceMs(settings.silence_detection_ms ?? 900);
    }
  }, [settings]);

  // Close modal with Escape
  useEffect(() => {
    if (!setupOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSetupOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setupOpen]);

  // Call duration timer
  useEffect(() => {
    if (!callActive) return;
    const timer = setInterval(() => setDurationSec((d) => d + 1), 1000);
    return () => clearInterval(timer);
  }, [callActive]);

  const stopCaptionProgression = useCallback((clearText = true) => {
    if (captionTimerRef.current) {
      clearInterval(captionTimerRef.current);
      captionTimerRef.current = null;
    }
    pendingCaptionRef.current = "";
    shownWordsCountRef.current = 0;
    estimatedAudioEndRef.current = 0;
    if (clearText) setCaptionText("");
  }, []);

  const advanceCaptionsForPlayback = useCallback((chunkDurationSec: number) => {
    const now = performance.now();
    estimatedAudioEndRef.current = Math.max(estimatedAudioEndRef.current, now) + chunkDurationSec * 1000;

    if (captionTimerRef.current) return;

    const tick = () => {
      const fullText = pendingCaptionRef.current.trim();
      if (!fullText) return;
      const words = fullText.split(/\s+/);
      if (shownWordsCountRef.current >= words.length) return;

      const remainingMs = Math.max(120, estimatedAudioEndRef.current - performance.now());
      const remainingWords = Math.max(1, words.length - shownWordsCountRef.current);
      const msPerWord = remainingMs / remainingWords;

      // Reveal next word smoothly in sync with audio playback clock
      if (msPerWord <= 140 || shownWordsCountRef.current === 0) {
        shownWordsCountRef.current += 1;
        setCaptionText(words.slice(0, shownWordsCountRef.current).join(" "));
      }
    };

    tick();
    captionTimerRef.current = setInterval(() => {
      const fullText = pendingCaptionRef.current.trim();
      if (!fullText) return;
      const words = fullText.split(/\s+/);
      if (shownWordsCountRef.current < words.length) {
        shownWordsCountRef.current += 1;
        setCaptionText(words.slice(0, shownWordsCountRef.current).join(" "));
      }
    }, 240);
  }, []);

  const clearAudioQueue = useCallback(() => {
    isPlayingQueueRef.current = false;
    audioSessionManager.clearPlayback(activeTurnIdRef.current);
    stopCaptionProgression(true);
  }, [stopCaptionProgression]);

  const finishTurn = useCallback((tid: number) => {
    if (tid !== activeTurnIdRef.current || completedTurn.current !== tid || drainedTurn.current !== tid) return;
    completedTurn.current = null;
    setCallState("listening");
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "ai_playback_ended", turn_id: tid }));
    }
  }, []);

  const playNextInQueue = useCallback(
    (chunkDurationSec = 0) => {
      if (!callActiveRef.current) {
        clearAudioQueue();
        return;
      }

      const audioCtx = audioCtxRef.current;
      if (audioCtx && audioCtx.state !== "closed") {
        const drained = audioSessionManager.drainToAudioContext(
          audioCtx,
          () => {
            isPlayingQueueRef.current = true;
            setCallState("speaking");
            advanceCaptionsForPlayback(chunkDurationSec || 1.2);
          },
          (tid) => {
            isPlayingQueueRef.current = false;
            // Ensure full spoken sentence shows cleanly when playback completes
            if (pendingCaptionRef.current.trim()) {
              setCaptionText(pendingCaptionRef.current.trim());
            }
            if (captionTimerRef.current) {
              clearInterval(captionTimerRef.current);
              captionTimerRef.current = null;
            }
            drainedTurn.current = tid;
            finishTurn(tid);
          }
        );
        if (drained) return;
      }

      audioSessionManager.playNextHtmlFallback("default", (tid) => {
        isPlayingQueueRef.current = false;
        if (pendingCaptionRef.current.trim()) {
          setCaptionText(pendingCaptionRef.current.trim());
        }
        drainedTurn.current = tid;
        finishTurn(tid);
      });
    },
    [advanceCaptionsForPlayback, clearAudioQueue, finishTurn]
  );

  const drawWaveform = useCallback(() => {
    const canvas = canvasRef.current;
    const analyser = analyserRef.current;
    if (!canvas || !analyser) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    const render = () => {
      if (!callActiveRef.current) return;
      analyser.getByteTimeDomainData(dataArray);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const gradient = ctx.createLinearGradient(0, 0, canvas.width, 0);
      if (isPlayingQueueRef.current) {
        gradient.addColorStop(0, "#8B5CF6");
        gradient.addColorStop(0.5, "#29E6B2");
        gradient.addColorStop(1, "#6C3BFF");
      } else {
        gradient.addColorStop(0, "#6C3BFF");
        gradient.addColorStop(0.5, "#A78BFA");
        gradient.addColorStop(1, "#6C3BFF");
      }

      ctx.lineWidth = 2.5;
      ctx.lineCap = "round";
      ctx.strokeStyle = gradient;
      ctx.beginPath();

      const sliceWidth = canvas.width / bufferLength;
      let x = 0;
      for (let i = 0; i < bufferLength; i++) {
        const v = dataArray[i] / 128.0;
        const y = (v * canvas.height) / 2;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
        x += sliceWidth;
      }
      ctx.lineTo(canvas.width, canvas.height / 2);
      ctx.stroke();
      animFrameRef.current = requestAnimationFrame(render);
    };
    render();
  }, []);

  const cleanupResources = useCallback(() => {
    callActiveRef.current = false;
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    audioSessionManager.resetAll();
    clearAudioQueue();
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    workletNodeRef.current?.disconnect();
    workletNodeRef.current = null;
    silentGainRef.current?.disconnect();
    silentGainRef.current = null;
    fallbackProcRef.current?.disconnect();
    fallbackProcRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    if (wsRef.current) {
      wsRef.current.onclose = null;
      wsRef.current.close();
      wsRef.current = null;
    }
    setMicLevel(0);
  }, [clearAudioQueue]);

  const endCall = useCallback(() => {
    intentionalCloseRef.current = true;
    cleanupResources();
    setCallActive(false);
    setMuted(false);
    setFullScreen(false);
    setDurationSec(0);
    setErrorMsg(null);
    setCaptionText("");
    setCallState("idle");
  }, [cleanupResources]);

  useEffect(() => {
    return () => {
      intentionalCloseRef.current = true;
      cleanupResources();
    };
  }, [cleanupResources]);

  const connectWebSocket = useCallback(
    (prefs: CallPreferences, isReconnect = false) => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) return;
      setCallState(isReconnect ? "reconnecting" : "connecting");

      completedTurn.current = null;
      drainedTurn.current = null;
      const ws = new WebSocket(`${WS_BASE}/ws/voice`);
      audioSessionManager.registerWebSocket(ws);
      wsRef.current = ws;

      ws.onopen = () => {
        setCallState("initializing");
        setErrorMsg(null);
        ws.send(
          JSON.stringify({
            type: "config",
            mode: prefs.mode,
            topic: prefs.topic,
            correction_mode: prefs.correctionMode,
            speaking_speed: prefs.speakingSpeed,
            ai_voice: prefs.aiVoice,
            show_hindi: prefs.showHindi,
            silence_ms: prefs.silenceMs,
            auto_greet: !isReconnect,
          })
        );
      };

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (ws !== wsRef.current) return;
        if (msg.type === "topic_update" || msg.type === "config_ack") {
          if (msg.topic) {
            setActiveTopic(msg.topic);
            prefs.topic = msg.topic;
          }
        }
        if (msg.type === "config_ack") {
          setCallState("listening");
        } else if (msg.type === "status") {
          const next = msg.status as CallState;
          if (next === "listening" && !isPlayingQueueRef.current) {
            setCallState("listening");
          } else if (next === "thinking" || next === "speaking" || next === "error") {
            setCallState(next);
          }
        } else if (msg.type === "ai_token") {
          if (msg.turn_id !== undefined && msg.turn_id < activeTurnIdRef.current) return;
          if (msg.turn_id !== undefined && msg.turn_id > activeTurnIdRef.current) {
            activeTurnIdRef.current = msg.turn_id;
            stopCaptionProgression(true);
          }
          // Captions are populated only by their corresponding WAV frames.
        } else if (msg.type === "barge_in_ack") {
          if (msg.turn_id !== undefined) activeTurnIdRef.current = msg.turn_id;
          clearAudioQueue();
          setCallState("listening");
        } else if (msg.type === "ai_audio_chunk") {
          if (!callActiveRef.current) return;
          const turnId = Number(msg.turn_id ?? 0);
          const genId = String(msg.generation_id ?? "");
          const chunkId = String(msg.audio_chunk_id ?? `${turnId}:${msg.seq ?? 0}`);
          if (turnId < activeTurnIdRef.current) return;
          if (turnId > activeTurnIdRef.current) {
            clearAudioQueue();
            activeTurnIdRef.current = turnId;
          }
          if (msg.audio_base64) {
            const chunkDur = estimateWavDurationSec(msg.audio_base64);
            const accepted = audioSessionManager.acceptChunk({
              turnId,
              generationId: genId,
              audioChunkId: chunkId,
              seq: Number(msg.seq ?? 0),
              audioBase64: msg.audio_base64,
            });
            if (accepted) {
              drainedTurn.current = null;
              pendingCaptionRef.current = [pendingCaptionRef.current, msg.text].filter(Boolean).join(" ");
              playNextInQueue(chunkDur);
            }
          }
        } else if (msg.type === "ai_complete") {
          if (msg.turn_id !== undefined && msg.turn_id < activeTurnIdRef.current) return;
          completedTurn.current = msg.turn_id;
          finishTurn(msg.turn_id);
          if (msg.text && !pendingCaptionRef.current.trim()) {
            pendingCaptionRef.current = msg.text;
          }
        } else if (msg.type === "error") {
          setErrorMsg(msg.message || "Unable to continue the call right now.");
          setCallState("error");
        }
      };

      ws.onerror = () => {
        setErrorMsg("Could not connect to the voice service. Please try again.");
      };

      ws.onclose = () => {
        if (!intentionalCloseRef.current && callActiveRef.current) {
          setCallState("reconnecting");
          reconnectTimerRef.current = setTimeout(() => connectWebSocket(prefs, true), 1500);
        }
      };
    },
    [clearAudioQueue, playNextInQueue, stopCaptionProgression]
  );

  const startCallWithPrefs = async (prefs: CallPreferences) => {
    if (callActiveRef.current || startingCallRef.current) return;
    startingCallRef.current = true;
    setErrorMsg(null);
    setCaptionText("");
    intentionalCloseRef.current = false;
    lastFrameSeqRef.current = 0;

    audioSessionManager.stopAllExternalAudio();
    if (streamRef.current || audioCtxRef.current) {
      cleanupResources();
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      audioSessionManager.registerMicStream(stream);
      streamRef.current = stream;

      stream.getAudioTracks().forEach((tr) => {
        tr.onended = () => {
          setErrorMsg("Your microphone was disconnected.");
          setCallState("error");
        };
      });

      const audioCtx = new AudioContext();
      if (audioCtx.state === "suspended") {
        await audioCtx.resume();
      }
      audioCtxRef.current = audioCtx;

      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 1024;
      analyserRef.current = analyser;
      source.connect(analyser);

      const silentGain = audioCtx.createGain();
      silentGain.gain.value = 0;
      silentGainRef.current = silentGain;

      if (audioCtx.audioWorklet) {
        await audioCtx.audioWorklet.addModule("/audio-processor.js");
        const workletNode = new AudioWorkletNode(audioCtx, "flexspeak-audio-processor");
        audioSessionManager.registerWorklet(workletNode);
        workletNodeRef.current = workletNode;
        workletNode.port.onmessage = (e) => {
          const { frameSeq, pcm16, rawRms } = e.data as {
            frameSeq: number;
            pcm16: ArrayBuffer;
            rawRms: number;
          };
          if (frameSeq <= lastFrameSeqRef.current) return;
          lastFrameSeqRef.current = frameSeq;
          setMicLevel(Math.min(1, rawRms * 15));
          if (wsRef.current?.readyState === WebSocket.OPEN) {
            wsRef.current.send(pcm16);
          }
        };
        source.connect(workletNode);
        workletNode.connect(silentGain);
        silentGain.connect(audioCtx.destination);
      } else {
        const proc = audioCtx.createScriptProcessor(2048, 1, 1);
        fallbackProcRef.current = proc;
        proc.onaudioprocess = (e) => {
          if (wsRef.current?.readyState !== WebSocket.OPEN) return;
          const input = e.inputBuffer.getChannelData(0);
          const pcm16 = new Int16Array(input.length);
          let sumSq = 0;
          for (let i = 0; i < input.length; i++) {
            const s = Math.max(-1, Math.min(1, input[i]));
            sumSq += s * s;
            pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
          }
          setMicLevel(Math.min(1, Math.sqrt(sumSq / input.length) * 15));
          wsRef.current.send(pcm16.buffer);
        };
        source.connect(proc);
        proc.connect(silentGain);
        silentGain.connect(audioCtx.destination);
      }

      callActiveRef.current = true;
      setCallActive(true);
      setDurationSec(0);
      connectWebSocket(prefs, false);
      requestAnimationFrame(drawWaveform);
    } catch (err) {
      const msg =
        err instanceof Error && err.name === "NotAllowedError"
          ? "Microphone permission is required to start a voice call. Please allow microphone access in your browser."
          : "Unable to access your microphone. Please check your device settings.";
      setErrorMsg(msg);
      setCallState("error");
      cleanupResources();
    } finally {
      startingCallRef.current = false;
    }
  };

  const handleConfirmStart = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedTopic = topic.trim();
    if (!cleanedTopic) {
      setFormError("Please enter a topic to practice.");
      return;
    }
    setFormError(null);
    const prefs: CallPreferences = {
      mode,
      topic: cleanedTopic,
      correctionMode,
      aiVoice,
      showHindi,
      speakingSpeed,
      silenceMs,
    };
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // ignore storage quota errors
    }
    setActiveTopic(cleanedTopic);
    setTopicOpen(false);
    setTopic(cleanedTopic);
    setSetupOpen(false);
    startCallWithPrefs(prefs);
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setCallState(next ? "muted" : "listening");
    wsRef.current?.send(JSON.stringify({ type: next ? "mute" : "unmute" }));
  };

  const formatDuration = (sec: number) => {
    const m = Math.floor(sec / 60).toString().padStart(2, "0");
    const s = (sec % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  };

  const orbScale = callActive
    ? callState === "speaking"
      ? 1.12
      : callState === "thinking"
      ? 1.04
      : 1 + micLevel * 0.22
    : 1;

  const statusLabel = getStatusLabel(callState, muted);

  return (
    <div
      className={
        fullScreen
          ? "fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#F6F5FF] dark:bg-animated-navy p-5 sm:p-7"
          : "h-[calc(100vh-124px)] max-h-[calc(100vh-124px)] flex flex-col overflow-hidden"
      }
    >
      {/* Active Call Top Bar */}
      {callActive && (
        <header className="flex items-center justify-between gap-4 pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-full bg-gradient-to-br from-[#6C3BFF] to-[#8B5CF6] flex items-center justify-center text-white font-bold text-sm shadow-md">
              A
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold leading-tight">Alex</div>
              <div className="text-xs text-muted-foreground truncate" title={activeTopic || topic}>{activeTopic || topic}</div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-sm font-mono font-semibold text-foreground/85 tabular-nums">
              {formatDuration(durationSec)}
            </span>
            <button
              type="button"
              onClick={() => setFullScreen((f) => !f)}
              className="p-2 rounded-full border border-border bg-white/60 dark:bg-white/5 hover:bg-muted transition-colors"
              aria-label={fullScreen ? "Exit fullscreen" : "Enter fullscreen"}
              title={fullScreen ? "Exit fullscreen" : "Enter fullscreen"}
            >
              {fullScreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
          </div>
        </header>
      )}

      {/* Meaningful error banner (only shown when needed) */}
      {errorMsg && (
        <div
          role="alert"
          className="mx-auto mb-4 w-full max-w-md rounded-2xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-center text-xs font-medium text-rose-500 dark:text-rose-300"
        >
          {errorMsg}
        </div>
      )}

      {/* Centered Single-Column Voice Stage */}
      <div className="flex-1 flex flex-col items-center justify-center text-center px-4 py-6">
        {!callActive ? (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="flex flex-col items-center gap-8 max-w-md w-full"
          >
            <div className="space-y-1.5">
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">AI Voice Coach</h1>
              <p className="text-sm font-semibold text-[#6C3BFF] dark:text-[#A78BFA]">Alex</p>
            </div>

            {/* Breathing AI Voice Orb */}
            <div className="relative flex items-center justify-center my-2">
              <motion.div
                aria-hidden="true"
                animate={{ scale: [1, 1.14, 1], opacity: [0.45, 0.72, 0.45] }}
                transition={{ duration: 4.2, repeat: Infinity, ease: "easeInOut" }}
                className="absolute -inset-8 rounded-full bg-gradient-to-tr from-[#6C3BFF]/40 via-[#8B5CF6]/30 to-[#29E6B2]/25 blur-3xl"
              />
              <motion.div
                animate={{ scale: [1, 1.04, 1] }}
                transition={{ duration: 3.6, repeat: Infinity, ease: "easeInOut" }}
                className="relative h-44 w-44 sm:h-48 sm:w-48 rounded-full bg-gradient-to-br from-[#6C3BFF] via-[#8B5CF6] to-[#4C1D95] shadow-[0_0_60px_rgba(124,58,237,0.5)] border border-white/20 flex items-center justify-center"
              >
                <div className="absolute inset-3 rounded-full bg-gradient-to-tr from-white/15 to-transparent" />
                <Volume2 className="h-14 w-14 text-white drop-shadow" />
              </motion.div>
            </div>

            <div className="space-y-2">
              <p className="text-xl sm:text-2xl font-bold tracking-tight">Hi, I&apos;m Alex.</p>
              <p className="text-sm sm:text-base text-muted-foreground">
                Let&apos;s practice your English together.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setFormError(null);
                setSetupOpen(true);
              }}
              className="inline-flex items-center justify-center gap-2.5 px-8 py-4 rounded-full bg-gradient-to-r from-[#6C3BFF] to-[#8B5CF6] hover:brightness-110 text-white font-semibold text-base shadow-[0_12px_36px_-8px_rgba(108,59,255,0.65)] transition-all hover:scale-[1.02] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#29E6B2]"
            >
              <Phone className="h-5 w-5" />
              Start Voice Call
            </button>
          </motion.div>
        ) : (
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.35 }}
            className="flex flex-col items-center justify-between flex-1 w-full max-w-2xl py-2 gap-4"
          >
            {/* Center Orb + Waveform + Status + Synced Caption */}
            <div className="flex-1 flex flex-col items-center justify-center gap-4 w-full min-h-0">
              <div className="relative flex items-center justify-center">
                <motion.div
                  aria-hidden="true"
                  animate={{
                    scale:
                      callState === "speaking"
                        ? [1, 1.24, 1.08]
                        : callState === "thinking"
                        ? [1, 1.15, 1]
                        : [1, 1.08, 1],
                    opacity: callState === "speaking" ? [0.55, 0.85, 0.55] : [0.35, 0.55, 0.35],
                  }}
                  transition={{
                    duration: callState === "speaking" ? 1.4 : callState === "thinking" ? 1.8 : 3.0,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                  className={`absolute -inset-10 rounded-full blur-3xl ${
                    callState === "speaking"
                      ? "bg-gradient-to-tr from-[#6C3BFF]/50 via-[#8B5CF6]/45 to-[#29E6B2]/45"
                      : "bg-gradient-to-tr from-[#6C3BFF]/45 via-[#8B5CF6]/35 to-[#29E6B2]/20"
                  }`}
                />

                <div
                  style={{ transform: `scale(${orbScale})`, transition: "transform 90ms ease-out" }}
                  className={`relative h-40 w-40 sm:h-48 sm:w-48 rounded-full border border-white/25 flex items-center justify-center shadow-2xl ${
                    callState === "speaking"
                      ? "bg-gradient-to-br from-[#6C3BFF] via-[#8B5CF6] to-[#29E6B2] shadow-[0_0_70px_rgba(41,230,178,0.4)]"
                      : callState === "thinking"
                      ? "bg-gradient-to-br from-[#4C1D95] via-[#6C3BFF] to-[#8B5CF6] animate-pulse"
                      : "bg-gradient-to-br from-[#6C3BFF] via-[#8B5CF6] to-[#4C1D95] shadow-[0_0_60px_rgba(124,58,237,0.5)]"
                  }`}
                >
                  <div className="absolute inset-4 rounded-full bg-gradient-to-tr from-white/20 to-transparent" />
                  <Volume2 className="h-16 w-16 text-white drop-shadow-md" />
                </div>
              </div>

              <canvas
                ref={canvasRef}
                width={380}
                height={56}
                className="w-full max-w-[380px] h-14 opacity-90"
                aria-hidden="true"
              />

              <p
                role="status"
                aria-live="polite"
                className={`text-sm font-semibold tracking-wide ${
                  callState === "speaking"
                    ? "text-emerald-600 dark:text-[#29E6B2]"
                    : callState === "error"
                    ? "text-rose-500"
                    : "text-[#6C3BFF] dark:text-[#C4B5FD]"
                }`}
              >
                {statusLabel}
              </p>

              {/* Synchronized AI Speech Captions */}
              <div className="min-h-[64px] max-w-xl px-4">
                {captionText && (
                  <p className="text-lg sm:text-xl font-medium leading-relaxed text-foreground/95 transition-opacity duration-200">
                    {captionText}
                  </p>
                )}
              </div>
            </div>

            {/* Bottom Controls: Mute / Unmute + End Call */}
            <div className="flex items-center justify-center gap-5 pb-2">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? "Unmute microphone" : "Mute microphone"}
                title={muted ? "Unmute" : "Mute"}
                className={`h-14 w-14 rounded-full flex items-center justify-center border transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#29E6B2] ${
                  muted
                    ? "bg-amber-500/20 border-amber-500/50 text-amber-500"
                    : "bg-white/80 dark:bg-white/10 border-border text-foreground hover:bg-muted"
                }`}
              >
                {muted ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
              </button>

              <button
                type="button"
                onClick={endCall}
                aria-label="End Call"
                title="End Call"
                className="h-14 px-7 rounded-full bg-rose-500 hover:bg-rose-600 text-white font-semibold text-sm inline-flex items-center gap-2 shadow-lg shadow-rose-500/30 transition-all hover:scale-[1.02] focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
              >
                <PhoneOff className="h-5 w-5" />
                End Call
              </button>
            </div>
          </motion.div>
        )}
      </div>

      {/* Call Configuration Modal */}
      <AnimatePresence>
        {setupOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#06091A]/70 backdrop-blur-sm p-0 sm:p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setSetupOpen(false);
            }}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="voice-setup-title"
              initial={{ opacity: 0, y: 24, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.98 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="w-full sm:max-w-[480px] rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#0D1330] border border-border shadow-2xl p-6 space-y-5 max-h-[92vh] overflow-y-auto"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 id="voice-setup-title" className="text-xl font-extrabold tracking-tight">
                    Set up your call
                  </h2>
                  <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                    Choose how you&apos;d like to practice today.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSetupOpen(false)}
                  aria-label="Close modal"
                  className="p-1.5 rounded-full hover:bg-muted text-muted-foreground transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {formError && (
                <p role="alert" className="text-xs font-medium text-rose-500">
                  {formError}
                </p>
              )}

              <form onSubmit={handleConfirmStart} className="space-y-4">
                {/* 1. Conversation Style */}
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-foreground/90">Conversation Style</span>
                  <select
                    value={mode}
                    onChange={(e) => setMode(e.target.value)}
                    className="w-full rounded-xl border border-border bg-muted/40 dark:bg-white/5 px-3.5 py-2.5 text-sm focus:border-[#8B5CF6] focus:outline-none"
                  >
                    {CONVERSATION_STYLES.map((opt) => (
                      <option key={opt.value} value={opt.value} className="bg-white dark:bg-[#0D1330]">
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                {/* 2. Topic */}
                <div className="relative space-y-1.5" onBlur={event => {
                  if (!event.currentTarget.contains(event.relatedTarget)) setTopicOpen(false);
                }} onKeyDown={event => {
                  if (event.key === "Escape") {
                    event.stopPropagation();
                    setTopicOpen(false);
                  }
                }}>
                  <label htmlFor="voice-topic" className="text-xs font-semibold text-foreground/90">Topic</label>
                  <input id="voice-topic" ref={topicInput} value={topic} maxLength={255}
                    autoComplete="off" placeholder="Search or type your own topic"
                    onFocus={event => {
                      event.target.select();
                      setTopicQuery("");
                      setTopicOpen(true);
                    }}
                    onClick={() => setTopicOpen(true)}
                    onChange={event => {
                      setTopic(event.target.value);
                      setTopicQuery(event.target.value.toLowerCase().trim());
                      setTopicOpen(true);
                    }}
                    className="w-full rounded-xl border border-border bg-muted/40 dark:bg-white/5 px-3.5 py-2.5 text-sm focus:border-[#8B5CF6] focus:outline-none"
                  />
                  {topicOpen && <div className="absolute z-30 max-h-52 w-full overflow-auto rounded-xl border border-border bg-background p-2 shadow-lg empty:hidden">
                    {Object.entries(TOPIC_GROUPS).map(([group, options]) => {
                      const matches = options.filter(item => (group + " " + item).toLowerCase().includes(topicQuery));
                      return matches.length ? <div key={group} role="group" aria-label={group}>
                        <div className="px-2 pt-2 text-xs font-semibold text-muted-foreground">{group}</div>
                        {matches.map(item => <button type="button" key={item}
                          className="block w-full rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted focus:bg-muted"
                          onClick={() => {
                            setTopic(item === "Custom Topic" ? "" : item);
                            topicInput.current?.focus();
                            setTopicOpen(false);
                          }}>{item}</button>)}
                      </div> : null;
                    })}
                  </div>}
                </div>

                {/* 3. Coaching Mode */}
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-foreground/90">Coaching Mode</span>
                  <select
                    value={correctionMode}
                    onChange={(e) => setCorrectionMode(e.target.value as CorrectionMode)}
                    className="w-full rounded-xl border border-border bg-muted/40 dark:bg-white/5 px-3.5 py-2.5 text-sm focus:border-[#8B5CF6] focus:outline-none"
                  >
                    {COACHING_MODES.map((opt) => (
                      <option key={opt.value} value={opt.value} className="bg-white dark:bg-[#0D1330]">
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                {/* 4. AI Voice */}
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-foreground/90">AI Voice</span>
                  <select
                    value={aiVoice}
                    onChange={(e) => setAiVoice(e.target.value)}
                    className="w-full rounded-xl border border-border bg-muted/40 dark:bg-white/5 px-3.5 py-2.5 text-sm focus:border-[#8B5CF6] focus:outline-none"
                  >
                    {AI_VOICES.map((opt) => (
                      <option key={opt.value} value={opt.value} className="bg-white dark:bg-[#0D1330]">
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                {/* 5. Show Hindi Explanations Toggle */}
                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs font-semibold text-foreground/90">Show Hindi Explanations</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={showHindi}
                    onClick={() => setShowHindi((v) => !v)}
                    className={`relative h-6 w-11 rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] ${
                      showHindi ? "bg-[#6C3BFF]" : "bg-slate-300 dark:bg-white/15"
                    }`}
                  >
                    <span
                      className={`block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                        showHindi ? "translate-x-5" : "translate-x-0.5"
                      }`}
                    />
                  </button>
                </div>

                {/* Collapsible Advanced Settings (ONLY Speed & Silence Sensitivity) */}
                <div className="pt-2 border-t border-border">
                  <button
                    type="button"
                    onClick={() => setAdvancedOpen((o) => !o)}
                    aria-expanded={advancedOpen}
                    className="w-full flex items-center justify-between text-xs font-semibold text-muted-foreground hover:text-foreground py-1 transition-colors"
                  >
                    <span>Advanced Settings</span>
                    <ChevronDown
                      className={`h-4 w-4 transition-transform duration-150 ${
                        advancedOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  <AnimatePresence>
                    {advancedOpen && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.18 }}
                        className="overflow-hidden space-y-4 pt-3"
                      >
                        <div className="space-y-1.5">
                          <div className="flex justify-between text-xs text-muted-foreground">
                            <span>AI Voice Speed</span>
                            <span className="font-semibold text-foreground">{speakingSpeed.toFixed(2)}x</span>
                          </div>
                          <input
                            type="range"
                            min="0.75"
                            max="1.4"
                            step="0.05"
                            value={speakingSpeed}
                            onChange={(e) => setSpeakingSpeed(parseFloat(e.target.value))}
                            className="w-full accent-[#6C3BFF]"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex justify-between text-xs text-muted-foreground">
                            <span>Silence Sensitivity</span>
                            <span className="font-semibold text-foreground">{silenceMs} ms</span>
                          </div>
                          <input
                            type="range"
                            min="600"
                            max="2500"
                            step="100"
                            value={silenceMs}
                            onChange={(e) => setSilenceMs(parseInt(e.target.value, 10))}
                            className="w-full accent-[#6C3BFF]"
                          />
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Modal Action Buttons */}
                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setSetupOpen(false)}
                    className="px-5 py-2.5 rounded-full border border-border text-sm font-medium hover:bg-muted transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-2.5 rounded-full bg-gradient-to-r from-[#6C3BFF] to-[#8B5CF6] hover:brightness-110 text-white text-sm font-semibold shadow-lg shadow-[#6C3BFF]/30 transition-all"
                  >
                    Start Call
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
