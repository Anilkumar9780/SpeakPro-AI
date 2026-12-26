"use client";

import { backendFetch } from "@/lib/api";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Pause,
  Phone,
  PhoneOff,
  Play,
  Send,
  Sparkles,
  Volume2,
  Wifi,
} from "lucide-react";
import { AccessibleDiff, DiffToken } from "@/components/AccessibleDiff";
import { API_BASE, WS_BASE } from "@/lib/api";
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

interface GrammarFeedback {
  has_errors: boolean;
  original: string;
  corrected: string;
  professional: string;
  explanation_en: string;
  explanation_hi: string;
  diff_tokens?: DiffToken[];
}

interface TranscriptEntry {
  role: "user" | "assistant";
  text: string;
  grammar?: GrammarFeedback | null;
}

interface QueuedAudioChunk {
  turnId: number;
  audioBase64: string;
}

interface MicDiagnostics {
  deviceLabel: string;
  permission: string;
  streamActive: boolean;
  trackEnabled: boolean;
  trackMuted: boolean;
  trackReadyState: string;
  audioCtxState: string;
  inputSampleRate: number;
  outputSampleRate: number;
  rawRms: number;
  peak: number;
  dbfs: number;
  workletFrames: number;
  pcmFrames: number;
  wsFramesSent: number;
  backendFrames: number;
  backendRms: number;
  noiseFloor: number;
  vadProb: number;
  vadThreshold: number;
  speechDetected: boolean;
  speechDurationMs: number;
  rejectedNoiseFrames: number;
  rejectedEchoFrames: number;
  echoProtected: boolean;
  activeTtsGenerations: number;
  cancelledGenerations: number;
  speakerVerification: string;
  appliedAec: boolean;
  appliedNs: boolean;
  appliedAgc: boolean;
  sttRequests: number;
  lastTranscript: string;
  lastAudioError: string;
}

function encodePcm16ToWav(pcm16Chunks: ArrayBuffer[], sampleRate = 16000): Blob {
  const totalBytes = pcm16Chunks.reduce((acc, b) => acc + b.byteLength, 0);
  const buffer = new ArrayBuffer(44 + totalBytes);
  const view = new DataView(buffer);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + totalBytes, true);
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
  view.setUint32(40, totalBytes, true);
  const out = new Uint8Array(buffer, 44);
  let offset = 0;
  for (const chunk of pcm16Chunks) {
    out.set(new Uint8Array(chunk), offset);
    offset += chunk.byteLength;
  }
  return new Blob([buffer], { type: "audio/wav" });
}

function concatArrayBuffersToBase64(chunks: ArrayBuffer[]): string {
  const totalBytes = chunks.reduce((acc, b) => acc + b.byteLength, 0);
  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const c of chunks) {
    merged.set(new Uint8Array(c), offset);
    offset += c.byteLength;
  }
  let binary = "";
  for (let i = 0; i < merged.byteLength; i += 8192) {
    binary += String.fromCharCode(...merged.subarray(i, i + 8192));
  }
  return btoa(binary);
}

export default function VoiceCoachPage() {
  const { settings } = useAppStore();
  const [callActive, setCallActive] = useState(false);
  const [muted, setMuted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [callState, setCallState] = useState<CallState>("idle");
  const [mode, setMode] = useState("friendly");
  const [topic, setTopic] = useState("Daily Life");
  const [correctionMode, setCorrectionMode] = useState<"conversation" | "instant" | "strict">("conversation");
  const [showHindi, setShowHindi] = useState(true);
  const [speakingSpeed, setSpeakingSpeed] = useState(1.0);
  const [aiVoice, setAiVoice] = useState("af_heart");
  const [silenceMs, setSilenceMs] = useState(900);
  const [autoGainControl, setAutoGainControl] = useState(true);
  const [speakerProfile, setSpeakerProfile] = useState<{
    enrolled: boolean;
    enabled: boolean;
    consent: boolean;
    enrolling: boolean;
    status: string | null;
  }>({ enrolled: false, enabled: false, consent: false, enrolling: false, status: null });
  const [fullScreen, setFullScreen] = useState(false);
  const [durationSec, setDurationSec] = useState(0);

  const [mics, setMics] = useState<MediaDeviceInfo[]>([]);
  const [speakers, setSpeakers] = useState<MediaDeviceInfo[]>([]);
  const [selectedMic, setSelectedMic] = useState("default");
  const [selectedSpeaker, setSelectedSpeaker] = useState("default");
  const [micLevel, setMicLevel] = useState(0);
  const [micTestStatus, setMicTestStatus] = useState<string | null>(null);
  const [micTestAudioUrl, setMicTestAudioUrl] = useState<string | null>(null);
  const [micTestTranscript, setMicTestTranscript] = useState<string | null>(null);
  const [micTesting, setMicTesting] = useState(false);
  const [speakerTestStatus, setSpeakerTestStatus] = useState<string | null>(null);
  const [pttMode, setPttMode] = useState(false);
  const [pttRecording, setPttRecording] = useState(false);
  const pttModeRef = useRef(false);
  const pttRecordingRef = useRef(false);
  const pttBufferRef = useRef<ArrayBuffer[]>([]);
  const [micWarning, setMicWarning] = useState<string | null>(null);
  const [micDiag, setMicDiag] = useState<MicDiagnostics>({
    deviceLabel: "—",
    permission: "prompt",
    streamActive: false,
    trackEnabled: false,
    trackMuted: false,
    trackReadyState: "—",
    audioCtxState: "—",
    inputSampleRate: 0,
    outputSampleRate: 16000,
    rawRms: 0,
    peak: 0,
    dbfs: -100,
    workletFrames: 0,
    pcmFrames: 0,
    wsFramesSent: 0,
    backendFrames: 0,
    backendRms: 0,
    noiseFloor: 0.002,
    vadProb: 0,
    vadThreshold: 0.005,
    speechDetected: false,
    speechDurationMs: 0,
    rejectedNoiseFrames: 0,
    rejectedEchoFrames: 0,
    echoProtected: false,
    activeTtsGenerations: 0,
    cancelledGenerations: 0,
    speakerVerification: "off",
    appliedAec: false,
    appliedNs: false,
    appliedAgc: false,
    sttRequests: 0,
    lastTranscript: "",
    lastAudioError: "",
  });

  const [suggestedResponses, setSuggestedResponses] = useState<string[]>([]);
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [sessionSummary, setSessionSummary] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [streamingText, setStreamingText] = useState("");
  const [latestGrammar, setLatestGrammar] = useState<GrammarFeedback | null>(null);
  const [latency, setLatency] = useState<{
    stt_ms?: number;
    eot_ms?: number;
    llm_ttft_ms?: number;
    first_phrase_ms?: number;
    tts_first_chunk_ms?: number;
    ttfa_ms?: number;
    ttfa_from_speech_end_ms?: number;
    frontend_playback_delay_ms?: number;
    llm_ms?: number;
    tts_ms?: number;
    tok_s?: number;
  }>({});
  const [diagOpen, setDiagOpen] = useState(false);
  const [includeTranscriptExport, setIncludeTranscriptExport] = useState(false);
  const [diagnostics, setDiagnostics] = useState<{
    active_llm?: string;
    active_stt?: string;
    active_tts?: string;
    inference_device?: string;
    conv_state?: { topic: string; subtopic: string; turn_count: number; last_action: string };
  }>({});
  const [previewingVoice, setPreviewingVoice] = useState(false);
  const [textInput, setTextInput] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const silentGainRef = useRef<GainNode | null>(null);
  const fallbackProcRef = useRef<ScriptProcessorNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animFrameRef = useRef<number | null>(null);

  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const audioQueueRef = useRef<QueuedAudioChunk[]>([]);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const nextPlayTimeRef = useRef<number>(0);
  const firstChunkRecvMsRef = useRef<{ turnId: number; t9: number } | null>(null);
  const isPlayingQueueRef = useRef(false);
  const activeTurnIdRef = useRef<number>(0);
  const callActiveRef = useRef(false);
  const startingCallRef = useRef(false);
  const lastFrameSeqRef = useRef<number>(0);
  const intentionalCloseRef = useRef(false);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (settings) {
      setShowHindi(settings.show_hindi_explanations ?? true);
      setSpeakingSpeed(settings.ai_speaking_speed ?? 1.0);
      setSilenceMs(settings.silence_detection_ms ?? 900);
    }
  }, [settings]);

  const refreshDevices = useCallback(() => {
    navigator.mediaDevices
      ?.enumerateDevices()
      .then((devices) => {
        setMics(devices.filter((d) => d.kind === "audioinput"));
        setSpeakers(devices.filter((d) => d.kind === "audiooutput"));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshDevices();
    navigator.mediaDevices?.addEventListener("devicechange", refreshDevices);
    navigator.permissions
      ?.query({ name: "microphone" as PermissionName })
      .then((res) => {
        setMicDiag((d) => ({ ...d, permission: res.state }));
        res.onchange = () => setMicDiag((d) => ({ ...d, permission: res.state }));
      })
      .catch(() => {});
    backendFetch(`${API_BASE}/api/v1/speech/speaker-profile`)
      .then((r) => (r.ok ? r.json() : null))
      .then((p) => {
        if (p) {
          setSpeakerProfile((prev) => ({
            ...prev,
            enrolled: Boolean(p.enrolled),
            enabled: Boolean(p.enabled),
            consent: Boolean(p.consent_given),
          }));
        }
      })
      .catch(() => {});
    return () => navigator.mediaDevices?.removeEventListener("devicechange", refreshDevices);
  }, [refreshDevices]);

  useEffect(() => {
    pttModeRef.current = pttMode;
  }, [pttMode]);

  useEffect(() => {
    if (!callActive || !pttMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space" && document.activeElement?.tagName !== "INPUT" && !pttRecordingRef.current) {
        e.preventDefault();
        pttBufferRef.current = [];
        pttRecordingRef.current = true;
        setPttRecording(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space" && pttRecordingRef.current) {
        e.preventDefault();
        pttRecordingRef.current = false;
        setPttRecording(false);
        const chunks = pttBufferRef.current.splice(0);
        if (chunks.length > 0 && wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({
              type: "ptt_utterance",
              pcm16_base64: concatArrayBuffersToBase64(chunks),
            })
          );
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [callActive, pttMode]);

  useEffect(() => {
    if (!callActive || paused) return;
    const timer = setInterval(() => setDurationSec((d) => d + 1), 1000);
    return () => clearInterval(timer);
  }, [callActive, paused]);

  const clearAudioQueue = useCallback(() => {
    audioQueueRef.current = [];
    isPlayingQueueRef.current = false;
    nextPlayTimeRef.current = 0;
    audioSessionManager.clearPlayback(activeTurnIdRef.current);
    for (const src of activeSourcesRef.current) {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {
        // ignore already-stopped sources
      }
    }
    activeSourcesRef.current = [];
    if (audioPlayerRef.current) {
      audioPlayerRef.current.onended = null;
      audioPlayerRef.current.pause();
      audioPlayerRef.current.src = "";
      audioPlayerRef.current = null;
    }
  }, []);

  const scheduleWavOnAudioContext = useCallback(
    (audioCtx: AudioContext, wavBase64: string, turnId: number): boolean => {
      try {
        const bin = atob(wavBase64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        if (bytes.byteLength <= 44) return false;

        const view = new DataView(bytes.buffer);
        const sampleRate = view.getUint32(24, true) || 24000;
        const numSamples = Math.floor((bytes.byteLength - 44) / 2);
        if (numSamples <= 0) return false;

        const audioBuffer = audioCtx.createBuffer(1, numSamples, sampleRate);
        const channel = audioBuffer.getChannelData(0);
        for (let i = 0; i < numSamples; i++) {
          channel[i] = view.getInt16(44 + i * 2, true) / 32768.0;
        }

        const src = audioCtx.createBufferSource();
        src.buffer = audioBuffer;
        src.connect(audioCtx.destination);

        const now = audioCtx.currentTime;
        const startAt = Math.max(now, nextPlayTimeRef.current);
        nextPlayTimeRef.current = startAt + audioBuffer.duration;
        activeSourcesRef.current.push(src);
        isPlayingQueueRef.current = true;

        src.onended = () => {
          activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== src);
          if (activeSourcesRef.current.length === 0 && audioQueueRef.current.length === 0) {
            isPlayingQueueRef.current = false;
            nextPlayTimeRef.current = 0;
            wsRef.current?.send(
              JSON.stringify({ type: "ai_playback_ended", turn_id: activeTurnIdRef.current })
            );
          }
        };

        if (firstChunkRecvMsRef.current && firstChunkRecvMsRef.current.turnId === turnId) {
          const delayMs = Number((performance.now() - firstChunkRecvMsRef.current.t9).toFixed(1));
          firstChunkRecvMsRef.current = null;
          setLatency((prev) => ({ ...prev, frontend_playback_delay_ms: delayMs }));
        }

        src.start(startAt);
        return true;
      } catch {
        return false;
      }
    },
    []
  );

  const playNextInQueue = useCallback(() => {
    if (!callActiveRef.current) {
      clearAudioQueue();
      return;
    }

    const audioCtx = audioCtxRef.current;
    if (audioCtx && audioCtx.state !== "closed") {
      const drained = audioSessionManager.drainToAudioContext(
        audioCtx,
        (tid) => {
          isPlayingQueueRef.current = true;
          if (firstChunkRecvMsRef.current && firstChunkRecvMsRef.current.turnId === tid) {
            const delayMs = Number((performance.now() - firstChunkRecvMsRef.current.t9).toFixed(1));
            firstChunkRecvMsRef.current = null;
            setLatency((prev) => ({ ...prev, frontend_playback_delay_ms: delayMs }));
          }
        },
        (tid) => {
          isPlayingQueueRef.current = false;
          wsRef.current?.send(JSON.stringify({ type: "ai_playback_ended", turn_id: tid }));
        }
      );
      if (drained) return;
    }

    audioSessionManager.playNextHtmlFallback(selectedSpeaker, (tid) => {
      isPlayingQueueRef.current = false;
      wsRef.current?.send(JSON.stringify({ type: "ai_playback_ended", turn_id: tid }));
    });
  }, [clearAudioQueue, selectedSpeaker]);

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
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = isPlayingQueueRef.current ? "#10b981" : "#6366f1";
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
    setPaused(false);
    setCallState("ended");
  }, [cleanupResources]);

  useEffect(() => {
    return () => {
      intentionalCloseRef.current = true;
      cleanupResources();
    };
  }, [cleanupResources]);

  useEffect(() => {
    if (!callActive || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(
      JSON.stringify({
        type: "config",
        mode,
        topic,
        correction_mode: correctionMode,
        speaking_speed: speakingSpeed,
        ai_voice: aiVoice,
        show_hindi: showHindi,
        silence_ms: silenceMs,
        auto_greet: false,
      })
    );
  }, [aiVoice, callActive, correctionMode, mode, showHindi, silenceMs, speakingSpeed, topic]);

  const connectWebSocket = useCallback(
    (isReconnect = false) => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) return;
      setCallState(isReconnect ? "reconnecting" : "connecting");

      const ws = new WebSocket(`${WS_BASE}/ws/voice`);
      audioSessionManager.registerWebSocket(ws);
      wsRef.current = ws;

      ws.onopen = () => {
        setCallState("initializing");
        setErrorMsg(null);
        ws.send(
          JSON.stringify({
            type: "config",
            mode,
            topic,
            correction_mode: correctionMode,
            speaking_speed: speakingSpeed,
            ai_voice: aiVoice,
            show_hindi: showHindi,
            silence_ms: silenceMs,
            auto_greet: !isReconnect,
          })
        );
      };

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.type === "config_ack") {
          if (msg.session_id) setSessionId(msg.session_id);
          setCallState("connected");
        } else if (msg.type === "status") {
          setCallState(msg.status as CallState);
        } else if (msg.type === "user_transcript") {
          setTranscript((prev) => [...prev, { role: "user", text: msg.text }]);
          setLatency((prev) => ({ ...prev, stt_ms: msg.stt_ms }));
        } else if (msg.type === "ai_token") {
          if (msg.turn_id !== undefined && msg.turn_id < activeTurnIdRef.current) return;
          if (msg.turn_id !== undefined) activeTurnIdRef.current = msg.turn_id;
          setStreamingText((prev) => prev + msg.token);
        } else if (msg.type === "barge_in_ack") {
          if (msg.turn_id !== undefined) activeTurnIdRef.current = msg.turn_id;
          clearAudioQueue();
          setStreamingText("");
          setCallState("interrupted");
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
          if (msg.seq === 0) {
            firstChunkRecvMsRef.current = { turnId, t9: performance.now() };
          }
          if (msg.audio_base64) {
            const accepted = audioSessionManager.acceptChunk({
              turnId,
              generationId: genId,
              audioChunkId: chunkId,
              seq: Number(msg.seq ?? 0),
              audioBase64: msg.audio_base64,
            });
            if (accepted) {
              playNextInQueue();
            }
          }
        } else if (msg.type === "speaker_rejected") {
          setMicWarning(`Ignored non-enrolled speaker (similarity ${msg.similarity ?? "?"}).`);
        } else if (msg.type === "vad_telemetry") {
          setMicDiag((d) => ({
            ...d,
            backendFrames: msg.backend_frames ?? d.backendFrames,
            backendRms: msg.backend_rms ?? d.backendRms,
            noiseFloor: msg.noise_floor ?? d.noiseFloor,
            vadProb: msg.vad_prob ?? d.vadProb,
            vadThreshold: msg.vad_threshold ?? d.vadThreshold,
            speechDetected: Boolean(msg.speech_detected),
            speechDurationMs: msg.speech_duration_ms ?? d.speechDurationMs,
            rejectedNoiseFrames: msg.rejected_noise_frames ?? d.rejectedNoiseFrames,
            rejectedEchoFrames: msg.rejected_echo_frames ?? d.rejectedEchoFrames,
            echoProtected: Boolean(msg.echo_protected),
            activeTtsGenerations: msg.active_tts_generations ?? d.activeTtsGenerations,
            cancelledGenerations: msg.cancelled_generations ?? d.cancelledGenerations,
            speakerVerification: msg.speaker_verification ?? d.speakerVerification,
            sttRequests: msg.stt_requests ?? d.sttRequests,
            lastTranscript: msg.last_transcript ?? d.lastTranscript,
          }));
        } else if (msg.type === "grammar_feedback") {
          if (msg.grammar) setLatestGrammar(msg.grammar);
        } else if (msg.type === "topic_update") {
          if (msg.topic) setTopic(msg.subtopic ? `${msg.topic} • ${msg.subtopic}` : msg.topic);
        } else if (msg.type === "ai_complete") {
          if (msg.turn_id !== undefined && msg.turn_id < activeTurnIdRef.current) return;
          setStreamingText("");
          if (msg.session_id) setSessionId(msg.session_id);
          if (Array.isArray(msg.suggested_responses)) setSuggestedResponses(msg.suggested_responses);
          setTranscript((prev) => [...prev, { role: "assistant", text: msg.text }]);
          if (msg.latency) setLatency((prev) => ({ ...msg.latency, frontend_playback_delay_ms: prev.frontend_playback_delay_ms }));
          if (msg.diagnostics) setDiagnostics(msg.diagnostics);
        } else if (msg.type === "error") {
          setErrorMsg(msg.message);
          setCallState("error");
        }
      };

      ws.onerror = () => {
        setErrorMsg("Backend WebSocket error. Check if FastAPI is running on port 8000.");
      };

      ws.onclose = () => {
        if (!intentionalCloseRef.current && callActiveRef.current) {
          setCallState("reconnecting");
          reconnectTimerRef.current = setTimeout(() => connectWebSocket(true), 1500);
        }
      };
    },
    [aiVoice, clearAudioQueue, correctionMode, mode, playNextInQueue, showHindi, silenceMs, speakingSpeed, topic]
  );

  const startCall = async () => {
    if (callActiveRef.current || startingCallRef.current) return;
    startingCallRef.current = true;
    setErrorMsg(null);
    intentionalCloseRef.current = false;
    lastFrameSeqRef.current = 0;

    audioSessionManager.stopAllExternalAudio();
    if (streamRef.current || audioCtxRef.current) {
      cleanupResources();
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: selectedMic !== "default" ? { exact: selectedMic } : undefined,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl,
          channelCount: 1,
        },
      });
      audioSessionManager.registerMicStream(stream);
      streamRef.current = stream;
      const track = stream.getAudioTracks()[0];
      const trackSettings = (track?.getSettings?.() || {}) as MediaTrackSettings & {
        echoCancellation?: boolean;
        noiseSuppression?: boolean;
        autoGainControl?: boolean;
      };
      setMicDiag((d) => ({
        ...d,
        deviceLabel: track?.label || "Default Microphone",
        permission: "granted",
        streamActive: stream.active,
        trackEnabled: Boolean(track?.enabled),
        trackMuted: Boolean(track?.muted),
        trackReadyState: track?.readyState || "unknown",
        inputSampleRate: Number(trackSettings.sampleRate || 0),
        appliedAec: Boolean(trackSettings.echoCancellation),
        appliedNs: Boolean(trackSettings.noiseSuppression),
        appliedAgc: Boolean(trackSettings.autoGainControl),
        lastAudioError: "",
      }));

      stream.getAudioTracks().forEach((tr) => {
        tr.onended = () => {
          setErrorMsg("Microphone disconnected during call.");
          setMicDiag((d) => ({ ...d, trackReadyState: "ended", streamActive: false, lastAudioError: "Track ended" }));
          setCallState("error");
        };
      });

      const audioCtx = new AudioContext();
      if (audioCtx.state === "suspended") {
        await audioCtx.resume();
      }
      audioCtxRef.current = audioCtx;
      setMicDiag((d) => ({
        ...d,
        audioCtxState: audioCtx.state,
        inputSampleRate: audioCtx.sampleRate,
      }));
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 1024;
      analyserRef.current = analyser;
      source.connect(analyser);

      // Silent GainNode keeps Chromium's AudioWorklet pull-graph active without mic feedback
      const silentGain = audioCtx.createGain();
      silentGain.gain.value = 0;
      silentGainRef.current = silentGain;

      // Prefer AudioWorklet (20ms 16kHz PCM16 frames off main thread)
      if (audioCtx.audioWorklet) {
        await audioCtx.audioWorklet.addModule("/audio-processor.js");
        const workletNode = new AudioWorkletNode(audioCtx, "flexspeak-audio-processor");
        audioSessionManager.registerWorklet(workletNode);
        workletNodeRef.current = workletNode;
        let pcmCount = 0;
        let wsSentCount = 0;
        workletNode.port.onmessage = (e) => {
          const { frameSeq, pcm16, rawRms, peak, dbfs, workletFrames, inputSampleRate } = e.data as {
            frameSeq: number;
            pcm16: ArrayBuffer;
            rawRms: number;
            peak: number;
            dbfs: number;
            workletFrames: number;
            inputSampleRate: number;
          };
          if (frameSeq <= lastFrameSeqRef.current) return;
          lastFrameSeqRef.current = frameSeq;
          pcmCount += 1;
          setMicLevel(Math.min(1, rawRms * 15));

          if (pttModeRef.current) {
            if (pttRecordingRef.current) {
              pttBufferRef.current.push(pcm16);
            }
          } else if (wsRef.current?.readyState === WebSocket.OPEN) {
            wsRef.current.send(pcm16);
            wsSentCount += 1;
          }

          if (pcmCount % 5 === 0) {
            setMicDiag((d) => ({
              ...d,
              audioCtxState: audioCtx.state,
              streamActive: stream.active,
              trackEnabled: Boolean(track?.enabled),
              trackMuted: Boolean(track?.muted),
              trackReadyState: track?.readyState || d.trackReadyState,
              inputSampleRate,
              rawRms: Number(rawRms.toFixed(5)),
              peak: Number(peak.toFixed(5)),
              dbfs: Number(dbfs.toFixed(1)),
              workletFrames,
              pcmFrames: pcmCount,
              wsFramesSent: wsSentCount,
            }));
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
      setMicWarning(null);
      setDurationSec(0);
      connectWebSocket(false);
      drawWaveform();

      setTimeout(() => {
        if (callActiveRef.current) {
          setMicDiag((curr) => {
            if (curr.workletFrames === 0) {
              setMicWarning("AudioWorklet produced 0 frames. Check AudioContext state or browser mic permissions.");
            } else if (curr.rawRms < 0.0001 && curr.peak < 0.0005) {
              setMicWarning("Microphone signal is completely flat (0.000 RMS). Check Windows mic mute/input device.");
            } else {
              setMicWarning(null);
            }
            return curr;
          });
        }
      }, 2000);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Microphone permission denied";
      setErrorMsg(`Microphone unavailable: ${msg}`);
      setMicDiag((d) => ({ ...d, permission: "denied", lastAudioError: msg }));
      setCallState("error");
      cleanupResources();
    } finally {
      startingCallRef.current = false;
    }
  };

  const testMicrophone = async () => {
    if (micTesting) return;
    setMicTesting(true);
    setMicTestTranscript(null);
    if (micTestAudioUrl) {
      URL.revokeObjectURL(micTestAudioUrl);
      setMicTestAudioUrl(null);
    }
    setMicTestStatus("Stage 1/3: Recording 5s via AudioWorklet (speak now)...");
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: selectedMic !== "default" ? { exact: selectedMic } : undefined,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      const ctx = new AudioContext();
      if (ctx.state === "suspended") await ctx.resume();
      await ctx.audioWorklet.addModule("/audio-processor.js");
      const src = ctx.createMediaStreamSource(s);
      const node = new AudioWorkletNode(ctx, "flexspeak-audio-processor");
      const silent = ctx.createGain();
      silent.gain.value = 0;

      const capturedChunks: ArrayBuffer[] = [];
      let maxRms = 0;
      node.port.onmessage = (ev) => {
        const { pcm16, rawRms } = ev.data as { pcm16: ArrayBuffer; rawRms: number };
        capturedChunks.push(pcm16);
        if (rawRms > maxRms) maxRms = rawRms;
        setMicLevel(Math.min(1, rawRms * 15));
      };
      src.connect(node);
      node.connect(silent);
      silent.connect(ctx.destination);

      await new Promise((r) => setTimeout(r, 5000));
      node.disconnect();
      silent.disconnect();
      s.getTracks().forEach((t) => t.stop());
      ctx.close().catch(() => {});

      const wavBlob = encodePcm16ToWav(capturedChunks, 16000);
      setMicTestAudioUrl(URL.createObjectURL(wavBlob));
      setMicTestStatus(`Stage 2/3: Captured ${capturedChunks.length} frames (peak RMS=${maxRms.toFixed(4)}). Transcribing...`);

      const form = new FormData();
      form.append("audio", wavBlob, "mic_test.wav");
      const sttRes = await backendFetch(`${API_BASE}/api/v1/speech/transcribe`, {
        method: "POST",
        body: form,
      });
      if (!sttRes.ok) throw new Error(`STT HTTP ${sttRes.status}`);
      const data = (await sttRes.json()) as { text?: string; latency_ms?: number };
      setMicTestTranscript(data.text || "(empty transcript)");
      setMicTestStatus(`Stage 3/3: Pipeline OK (${data.latency_ms ?? 0} ms)`);
    } catch (err) {
      setMicTestStatus(`Failed: ${err instanceof Error ? err.message : "Mic error"}`);
    } finally {
      setMicTesting(false);
    }
  };

  const runFiveSecondVadBypass = async () => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      setMicTestStatus("Start a voice call first to use VAD bypass.");
      return;
    }
    setMicTestStatus("VAD Bypass: Recording 5s directly...");
    pttBufferRef.current = [];
    pttRecordingRef.current = true;
    const prevPtt = pttModeRef.current;
    pttModeRef.current = true;
    await new Promise((r) => setTimeout(r, 5000));
    pttRecordingRef.current = false;
    pttModeRef.current = prevPtt;
    const chunks = pttBufferRef.current.splice(0);
    if (chunks.length > 0) {
      wsRef.current.send(
        JSON.stringify({
          type: "ptt_utterance",
          pcm16_base64: concatArrayBuffersToBase64(chunks),
        })
      );
      setMicTestStatus(`VAD Bypass sent ${chunks.length} frames directly to Whisper.`);
    }
  };

  const testSpeaker = async () => {
    setSpeakerTestStatus("Playing test audio...");
    try {
      const res = await backendFetch(`${API_BASE}/api/tts/speak`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "Speaker test successful. Ready for your English call.", speed: 1.0 }),
      });
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const audio = new Audio(objUrl);
      if (selectedSpeaker !== "default" && "setSinkId" in audio) {
        (audio as HTMLAudioElement & { setSinkId: (id: string) => Promise<void> })
          .setSinkId(selectedSpeaker)
          .catch(() => {});
      }
      audio.onended = () => {
        URL.revokeObjectURL(objUrl);
        setSpeakerTestStatus("Speaker test complete.");
      };
      await audio.play();
    } catch {
      setSpeakerTestStatus("Could not play speaker test.");
    }
  };

  const previewSelectedVoice = async () => {
    if (callActiveRef.current) {
      setMicWarning("Voice preview is disabled during an active call.");
      return;
    }
    setPreviewingVoice(true);
    try {
      const res = await backendFetch(`${API_BASE}/api/tts/speak`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: "Hey! I'm Alex. How's your day going so far?",
          speed: speakingSpeed,
          voice: aiVoice,
        }),
      });
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const audio = new Audio(objUrl);
      audioSessionManager.registerPreviewPlayer(audio);
      if (selectedSpeaker !== "default" && "setSinkId" in audio) {
        (audio as HTMLAudioElement & { setSinkId: (id: string) => Promise<void> })
          .setSinkId(selectedSpeaker)
          .catch(() => {});
      }
      audio.onended = () => {
        URL.revokeObjectURL(objUrl);
        setPreviewingVoice(false);
      };
      await audio.play();
    } catch {
      setPreviewingVoice(false);
    }
  };

  const enrollSpeakerVoice = async () => {
    if (!speakerProfile.consent) {
      setSpeakerProfile((p) => ({ ...p, status: "Please check consent to store a local voiceprint." }));
      return;
    }
    if (callActiveRef.current) {
      setSpeakerProfile((p) => ({ ...p, status: "End the current call before enrolling." }));
      return;
    }
    setSpeakerProfile((p) => ({ ...p, enrolling: true, status: "Recording 4s voice sample (speak naturally)..." }));
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: selectedMic !== "default" ? { exact: selectedMic } : undefined,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl,
        },
      });
      const ctx = new AudioContext();
      if (ctx.state === "suspended") await ctx.resume();
      await ctx.audioWorklet.addModule("/audio-processor.js");
      const src = ctx.createMediaStreamSource(s);
      const node = new AudioWorkletNode(ctx, "flexspeak-audio-processor");
      const silent = ctx.createGain();
      silent.gain.value = 0;
      const chunks: ArrayBuffer[] = [];
      node.port.onmessage = (ev) => chunks.push((ev.data as { pcm16: ArrayBuffer }).pcm16);
      src.connect(node);
      node.connect(silent);
      silent.connect(ctx.destination);
      await new Promise((r) => setTimeout(r, 4000));
      node.disconnect();
      silent.disconnect();
      s.getTracks().forEach((t) => t.stop());
      ctx.close().catch(() => {});

      const res = await backendFetch(`${API_BASE}/api/v1/speech/speaker-profile/enroll`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pcm16_base64: concatArrayBuffersToBase64(chunks),
          consent: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Enrollment failed");
      setSpeakerProfile((p) => ({
        ...p,
        enrolled: true,
        enabled: true,
        enrolling: false,
        status: "Local voice profile saved and enabled.",
      }));
    } catch (err) {
      setSpeakerProfile((p) => ({
        ...p,
        enrolling: false,
        status: err instanceof Error ? err.message : "Enrollment failed",
      }));
    }
  };

  const exportDiagnostics = () => {
    const payload = {
      exported_at: new Date().toISOString(),
      call_state: callState,
      ws_status: wsRef.current ? wsRef.current.readyState : -1,
      audio_queue_chunks: audioQueueRef.current.length,
      latency,
      diagnostics,
      ...(includeTranscriptExport ? { transcript } : {}),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "flexspeak-voice-diagnostics.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setCallState(next ? "muted" : "listening");
    wsRef.current?.send(JSON.stringify({ type: next ? "mute" : "unmute" }));
  };

  const togglePause = () => {
    const next = !paused;
    setPaused(next);
    wsRef.current?.send(JSON.stringify({ type: next ? "pause" : "resume" }));
  };

  const sendTextTurn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim()) return;
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      setErrorMsg("Start the call first to send messages.");
      return;
    }
    const text = textInput.trim();
    setTranscript((prev) => [...prev, { role: "user", text }]);
    wsRef.current.send(JSON.stringify({ type: "text_turn", text }));
    setTextInput("");
  };

  const formatDuration = (sec: number) => {
    const m = Math.floor(sec / 60).toString().padStart(2, "0");
    const s = (sec % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  };

  const orbScale = callActive
    ? callState === "speaking"
      ? 1.12
      : 1 + micLevel * 0.25
    : 1;

  return (
    <div
      className={
        fullScreen
          ? "fixed inset-0 z-50 bg-animated-navy p-6 overflow-y-auto space-y-6"
          : "space-y-6"
      }
    >
      <div className="glass-card rounded-2xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">
            AI Voice Coach <span className="text-gradient-purple">(Alex)</span>
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Full-duplex local voice call • AudioWorklet + Streaming Kokoro TTS + Barge-in
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border font-medium ${
              callState === "reconnecting" || callState === "error"
                ? "border-amber-500/40 text-amber-400 bg-amber-500/10"
                : callActive
                ? "border-[#29E6B2]/40 text-emerald-600 dark:text-[#29E6B2] bg-[#29E6B2]/10"
                : "border-border text-muted-foreground bg-muted/40"
            }`}
          >
            <Wifi className="h-3 w-3" />
            {callState === "reconnecting" ? "Reconnecting" : callActive ? "Connected" : "Standby"}
          </span>
          {latency.stt_ms !== undefined && (
            <span className="px-2.5 py-1 rounded-full bg-muted/50 border border-border">STT: {latency.stt_ms}ms</span>
          )}
          {latency.ttfa_ms !== undefined && (
            <span className="px-2.5 py-1 rounded-full bg-muted/50 border border-border">First Audio: {latency.ttfa_ms}ms</span>
          )}
          {latency.llm_ms !== undefined && (
            <span className="px-2.5 py-1 rounded-full bg-muted/50 border border-border">LLM: {latency.llm_ms}ms</span>
          )}
          <span className="px-3 py-1 rounded-full bg-[#6C3BFF]/20 border border-[#8B5CF6]/35 text-[#6C3BFF] dark:text-[#C4B5FD] font-mono font-semibold">
            {formatDuration(durationSec)}
          </span>
          <button
            type="button"
            onClick={() => setFullScreen(!fullScreen)}
            className="p-1.5 rounded-lg border border-border bg-muted/40 hover:bg-muted transition-colors"
            title={fullScreen ? "Exit Full Screen" : "Full Screen Mode"}
          >
            {fullScreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/35 text-xs text-rose-400 backdrop-blur-md">
          {errorMsg}
        </div>
      )}

      {micWarning && (
        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/35 text-xs text-amber-400 backdrop-blur-md">
          {micWarning}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 xl:col-span-8 glass-card rounded-3xl p-6 flex flex-col items-center justify-between gap-5 min-h-[540px] relative overflow-hidden">
          <div className="w-full flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-[#6C3BFF]/15 border border-[#8B5CF6]/30 text-[#6C3BFF] dark:text-[#C4B5FD] font-semibold capitalize">
                {mode} mode
              </span>
              <span className="text-muted-foreground font-medium">{topic}</span>
            </div>
            <span
              className={`px-3 py-1 rounded-full font-semibold capitalize border ${
                callState === "speaking"
                  ? "bg-[#29E6B2]/15 border-[#29E6B2]/35 text-emerald-600 dark:text-[#29E6B2]"
                  : callState === "thinking"
                  ? "bg-amber-500/15 border-amber-500/35 text-amber-400"
                  : callState === "user_speaking" || callState === "listening"
                  ? "bg-[#6C3BFF]/20 border-[#8B5CF6]/40 text-[#6C3BFF] dark:text-[#C4B5FD]"
                  : callState === "error"
                  ? "bg-rose-500/15 border-rose-500/35 text-rose-400"
                  : "bg-muted/50 border-border text-muted-foreground"
              }`}
            >
              {micWarning && callState === "listening" ? "mic inactive" : callState.replace("_", " ")}
            </span>
          </div>

          {/* Audio-Reactive Voice Orb */}
          <div className="my-6 flex flex-col items-center">
            <div className="relative flex items-center justify-center">
              <div
                aria-hidden="true"
                className={`absolute -inset-6 rounded-full blur-2xl transition-opacity duration-500 ${
                  callState === "speaking"
                    ? "bg-[#29E6B2]/30 opacity-100"
                    : callState === "thinking"
                    ? "bg-amber-500/25 opacity-100"
                    : "bg-[#7C3AED]/35 opacity-80"
                }`}
              />
              <div
                style={{ transform: `scale(${orbScale})`, transition: "transform 90ms ease-out" }}
                className={`relative h-40 w-40 rounded-full flex items-center justify-center shadow-2xl border border-white/20 ${
                  callState === "speaking"
                    ? "bg-gradient-to-br from-[#29E6B2] via-emerald-500 to-teal-700 shadow-[#29E6B2]/40 animate-pulse-orb"
                    : callState === "thinking"
                    ? "bg-gradient-to-br from-amber-400 to-orange-600 shadow-amber-500/40"
                    : "bg-gradient-to-br from-[#6C3BFF] via-[#8B5CF6] to-indigo-700 shadow-[#7C3AED]/50 animate-pulse-orb"
                }`}
              >
                <Volume2 className="h-14 w-14 text-white drop-shadow" />
              </div>
            </div>

            <canvas ref={canvasRef} width={380} height={64} className="mt-6 rounded-xl bg-[#06091A]/35 border border-border/60" />

            {/* Real Mic Volume Meter */}
            <div className="w-56 h-2 bg-muted/60 rounded-full overflow-hidden mt-2.5 border border-border/60">
              <div
                className="h-full bg-gradient-to-r from-[#6C3BFF] via-[#A78BFA] to-[#29E6B2] transition-all duration-75"
                style={{ width: `${Math.round(micLevel * 100)}%` }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            {!callActive ? (
              <button
                onClick={startCall}
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-gradient-to-r from-emerald-500 to-[#29E6B2] hover:brightness-110 text-[#06091A] font-bold text-sm shadow-[0_0_28px_-6px_rgba(41,230,178,0.65)] transition-all hover:scale-[1.02]"
              >
                <Phone className="h-4 w-4" /> Start Voice Call
              </button>
            ) : (
              <>
                <button
                  onClick={toggleMute}
                  className={`p-3 rounded-full border ${
                    muted ? "bg-rose-500/20 border-rose-500 text-rose-400" : "border-border hover:bg-muted"
                  }`}
                  title={muted ? "Unmute" : "Mute"}
                >
                  {muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                </button>
                <button
                  onClick={togglePause}
                  className="p-3 rounded-full border border-border hover:bg-muted"
                  title={paused ? "Resume" : "Pause"}
                >
                  {paused ? <Play className="h-5 w-5" /> : <Pause className="h-5 w-5" />}
                </button>
                <button
                  onClick={() => {
                    clearAudioQueue();
                    wsRef.current?.send(JSON.stringify({ type: "barge_in" }));
                  }}
                  className="px-4 py-2.5 rounded-full border border-border text-xs font-medium hover:bg-muted"
                >
                  Interrupt AI
                </button>
                {pttMode && (
                  <button
                    onMouseDown={() => {
                      pttBufferRef.current = [];
                      pttRecordingRef.current = true;
                      setPttRecording(true);
                    }}
                    onMouseUp={() => {
                      if (!pttRecordingRef.current) return;
                      pttRecordingRef.current = false;
                      setPttRecording(false);
                      const chunks = pttBufferRef.current.splice(0);
                      if (chunks.length > 0 && wsRef.current?.readyState === WebSocket.OPEN) {
                        wsRef.current.send(
                          JSON.stringify({
                            type: "ptt_utterance",
                            pcm16_base64: concatArrayBuffersToBase64(chunks),
                          })
                        );
                      }
                    }}
                    className={`px-4 py-2.5 rounded-full text-xs font-semibold ${
                      pttRecording ? "bg-amber-500 text-white animate-pulse" : "bg-indigo-500 text-white"
                    }`}
                  >
                    {pttRecording ? "Release to Send" : "Hold to Talk (Space)"}
                  </button>
                )}
                <button
                  onClick={endCall}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-rose-500 hover:bg-rose-600 text-white font-semibold text-sm"
                >
                  <PhoneOff className="h-4 w-4" /> End Call
                </button>
              </>
            )}
          </div>

          <div className="w-full mt-6 space-y-3">
            <div className="max-h-48 overflow-y-auto space-y-2 p-3 rounded-xl bg-muted/40 border border-border text-sm">
              {transcript.length === 0 && !streamingText && (
                <p className="text-xs text-muted-foreground text-center py-4">
                  Click Start Voice Call—your AI partner will greet you automatically.
                </p>
              )}
              {transcript.map((item, idx) => (
                <div key={idx} className={item.role === "user" ? "text-right" : "text-left"}>
                  <span
                    className={`inline-block px-3 py-1.5 rounded-xl max-w-[85%] text-xs ${
                      item.role === "user"
                        ? "bg-indigo-500 text-white"
                        : "bg-card border border-border text-foreground"
                    }`}
                  >
                    {item.text}
                  </span>
                </div>
              ))}
              {streamingText && (
                <div className="text-left">
                  <span className="inline-block px-3 py-1.5 rounded-xl bg-card border border-border text-xs">
                    {streamingText}
                  </span>
                </div>
              )}
            </div>

            <form onSubmit={sendTextTurn} className="flex gap-2">
              <input
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="Type a message during call..."
                className="flex-1 px-3 py-2 rounded-lg bg-background border border-border text-sm"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-indigo-500 hover:bg-indigo-600 text-white text-sm"
                aria-label="Send message"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>

            {suggestedResponses.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {suggestedResponses.map((s, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      if (wsRef.current?.readyState === WebSocket.OPEN) {
                        setTranscript((prev) => [...prev, { role: "user", text: s }]);
                        wsRef.current.send(JSON.stringify({ type: "text_turn", text: s }));
                      }
                    }}
                    className="text-left text-[11px] px-2.5 py-1 rounded-full border border-indigo-500/30 bg-indigo-500/10 text-indigo-300 hover:bg-indigo-500/20"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}

            {sessionId && (
              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await backendFetch(`${API_BASE}/api/sessions/${sessionId}/end-feedback`, {
                      method: "POST",
                    });
                    if (res.ok) {
                      const data = await res.json();
                      setSessionSummary(data.summary);
                    }
                  }}
                  className="text-xs text-indigo-400 hover:underline"
                >
                  Get End-of-Session Feedback
                </button>
                {sessionSummary && <span className="text-xs text-emerald-400">{sessionSummary}</span>}
              </div>
            )}
          </div>
        </div>

        {/* Right Panel: Config + Hardware Tests + Live Corrections */}
        <div className="lg:col-span-5 xl:col-span-4 space-y-5">
          <div className="glass-card rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-bold">Call Configuration</h2>

            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Conversation Style</label>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-background border border-border text-xs"
              >
                <option value="friendly">Friendly Conversation</option>
                <option value="professional">Professional Conversation</option>
                <option value="interview">AI Interview</option>
                <option value="teacher">English Teacher</option>
                <option value="random">Random Conversation</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Topic</label>
              <input
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-background border border-border text-xs"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Coaching Mode</label>
              <select
                value={correctionMode}
                onChange={(e) => setCorrectionMode(e.target.value as "conversation" | "instant" | "strict")}
                className="w-full px-3 py-2 rounded-lg bg-background border border-border text-xs"
              >
                <option value="conversation">Natural Conversation (Default)</option>
                <option value="instant">Instant Correction</option>
                <option value="strict">Teacher Mode</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Microphone</label>
              <select
                value={selectedMic}
                onChange={(e) => setSelectedMic(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-background border border-border text-xs"
              >
                <option value="default">System Default Microphone</option>
                {mics.map((m) => (
                  <option key={m.deviceId} value={m.deviceId}>
                    {m.label || `Mic ${m.deviceId.slice(0, 8)}`}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Speaker</label>
              <select
                value={selectedSpeaker}
                onChange={(e) => setSelectedSpeaker(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-background border border-border text-xs"
              >
                <option value="default">System Default Speaker</option>
                {speakers.map((sp) => (
                  <option key={sp.deviceId} value={sp.deviceId}>
                    {sp.label || `Speaker ${sp.deviceId.slice(0, 8)}`}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={testMicrophone}
                disabled={micTesting}
                className="flex-1 py-1.5 rounded-lg border border-border text-[11px] hover:bg-muted disabled:opacity-50"
              >
                {micTesting ? "Recording 5s..." : "Test Mic (5s)"}
              </button>
              <button
                type="button"
                onClick={testSpeaker}
                className="flex-1 py-1.5 rounded-lg border border-border text-[11px] hover:bg-muted"
              >
                Test Speaker
              </button>
            </div>
            {(micTestStatus || speakerTestStatus) && (
              <p className="text-[11px] text-indigo-400">{micTestStatus || speakerTestStatus}</p>
            )}
            {micTestAudioUrl && (
              <audio controls src={micTestAudioUrl} className="w-full h-8 mt-1" />
            )}
            {micTestTranscript !== null && (
              <p className="text-[11px] text-emerald-400">Heard: {micTestTranscript}</p>
            )}

            <label className="flex items-center justify-between text-xs pt-1">
              <span>Push-to-Talk Mode (Hold Space)</span>
              <input
                type="checkbox"
                checked={pttMode}
                onChange={(e) => setPttMode(e.target.checked)}
              />
            </label>

            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">AI Voice (Alex)</label>
              <div className="flex gap-1.5">
                <select
                  value={aiVoice}
                  onChange={(e) => setAiVoice(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-lg bg-background border border-border text-xs"
                >
                  <option value="af_heart">Heart (Warm Female)</option>
                  <option value="af_bella">Bella (Clear Female)</option>
                  <option value="af_nicole">Nicole (Calm Female)</option>
                  <option value="am_adam">Adam (Friendly Male)</option>
                  <option value="am_michael">Michael (Deep Male)</option>
                </select>
                <button
                  type="button"
                  onClick={previewSelectedVoice}
                  disabled={previewingVoice}
                  className="px-2.5 py-2 rounded-lg border border-border text-[11px] hover:bg-muted disabled:opacity-50"
                >
                  {previewingVoice ? "..." : "Preview"}
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>AI Voice Speed</span>
                <span>{speakingSpeed}x</span>
              </div>
              <input
                type="range"
                min="0.75"
                max="1.4"
                step="0.05"
                value={speakingSpeed}
                onChange={(e) => setSpeakingSpeed(parseFloat(e.target.value))}
                className="w-full"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Silence Sensitivity</span>
                <span>{silenceMs} ms</span>
              </div>
              <input
                type="range"
                min="600"
                max="2500"
                step="100"
                value={silenceMs}
                onChange={(e) => setSilenceMs(parseInt(e.target.value, 10))}
                className="w-full"
              />
            </div>

            <label className="flex items-center justify-between text-xs pt-1">
              <span>Show Hindi Explanations</span>
              <input
                type="checkbox"
                checked={showHindi}
                onChange={(e) => setShowHindi(e.target.checked)}
              />
            </label>

            <label className="flex items-center justify-between text-xs pt-1">
              <span>Auto Gain Control (AGC)</span>
              <input
                type="checkbox"
                checked={autoGainControl}
                onChange={(e) => setAutoGainControl(e.target.checked)}
              />
            </label>

            <div className="pt-2 border-t border-border space-y-1.5">
              <div className="flex items-center justify-between text-xs font-medium">
                <span>Recognize My Voice (Optional)</span>
                {speakerProfile.enrolled && (
                  <input
                    type="checkbox"
                    checked={speakerProfile.enabled}
                    onChange={async (e) => {
                      const enabled = e.target.checked;
                      const res = await backendFetch(`${API_BASE}/api/v1/speech/speaker-profile/toggle`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ enabled }),
                      });
                      if (res.ok) {
                        setSpeakerProfile((p) => ({ ...p, enabled }));
                      }
                    }}
                  />
                )}
              </div>
              <label className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                <input
                  type="checkbox"
                  checked={speakerProfile.consent}
                  onChange={(e) => setSpeakerProfile((p) => ({ ...p, consent: e.target.checked }))}
                />
                Store voiceprint locally (no raw audio saved)
              </label>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={enrollSpeakerVoice}
                  disabled={speakerProfile.enrolling}
                  className="flex-1 py-1 rounded border border-border text-[11px] hover:bg-muted disabled:opacity-50"
                >
                  {speakerProfile.enrolling ? "Enrolling 4s..." : speakerProfile.enrolled ? "Re-enroll (4s)" : "Enroll Voice (4s)"}
                </button>
                {speakerProfile.enrolled && (
                  <button
                    type="button"
                    onClick={async () => {
                      await backendFetch(`${API_BASE}/api/v1/speech/speaker-profile`, { method: "DELETE" });
                      setSpeakerProfile((p) => ({ ...p, enrolled: false, enabled: false, status: "Local voice profile deleted." }));
                    }}
                    className="px-2 py-1 rounded border border-rose-500/40 text-[11px] text-rose-400 hover:bg-rose-500/10"
                  >
                    Delete
                  </button>
                )}
              </div>
              {speakerProfile.status && (
                <p className="text-[10px] text-indigo-400">{speakerProfile.status}</p>
              )}
            </div>
          </div>

          <div className="glass-card rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-bold flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-amber-400" /> Live Correction Panel
            </h2>
            {latestGrammar ? (
              <div className="space-y-2 text-xs">
                {latestGrammar.diff_tokens && <AccessibleDiff tokens={latestGrammar.diff_tokens} />}
                <div>
                  <span className="text-muted-foreground">Professional: </span>
                  <span className="text-indigo-400 font-medium">{latestGrammar.professional}</span>
                </div>
                {latestGrammar.explanation_en && (
                  <p className="text-muted-foreground">{latestGrammar.explanation_en}</p>
                )}
                {showHindi && latestGrammar.explanation_hi && (
                  <p className="p-2 rounded bg-muted/60 text-foreground">{latestGrammar.explanation_hi}</p>
                )}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Grammar & phrasing suggestions appear here without delaying your voice reply.
              </p>
            )}
          </div>

          {/* Collapsible Developer Diagnostics (disabled/collapsed by default) */}
          <div className="glass-card rounded-2xl p-5 space-y-2.5">
            <button
              type="button"
              onClick={() => setDiagOpen(!diagOpen)}
              className="w-full flex items-center justify-between text-xs font-bold text-muted-foreground hover:text-foreground"
            >
              <span>Developer Diagnostics</span>
              <span>{diagOpen ? "Hide" : "Show"}</span>
            </button>

            {diagOpen && (
              <div className="pt-2 space-y-1.5 text-[11px] text-muted-foreground border-t border-border">
                <div>LLM: {diagnostics.active_llm || "—"} | {latency.tok_s ?? "—"} tok/s</div>
                <div>STT: {diagnostics.active_stt || "—"} ({latency.stt_ms ?? "—"} ms)</div>
                <div>TTS: {diagnostics.active_tts || "—"} ({latency.tts_ms ?? "—"} ms)</div>
                <div>Device: {diagnostics.inference_device || "—"}</div>
                <div>
                  EOT: {latency.eot_ms ?? "—"}ms | TTFT: {latency.llm_ttft_ms ?? "—"}ms | Phrase1: {latency.first_phrase_ms ?? "—"}ms | TTS1: {latency.tts_first_chunk_ms ?? "—"}ms
                </div>
                <div>
                  TTFA: {latency.ttfa_ms ?? "—"}ms | T0→T8: {latency.ttfa_from_speech_end_ms ?? "—"}ms | PlayDelay: {latency.frontend_playback_delay_ms ?? "—"}ms | Speed: {latency.tok_s ?? "—"} tok/s
                </div>
                <div>
                  State: {diagnostics.conv_state?.topic || topic} ({diagnostics.conv_state?.last_action || "idle"}) | Queue: {audioQueueRef.current.length}
                </div>
                <div className="pt-1 border-t border-border space-y-0.5 font-mono text-[10px]">
                  {(() => {
                    const rt = audioSessionManager.getCounters();
                    return (
                      <>
                        <div>
                          Streams: {rt.activeMicStreams} | Worklets: {rt.activeWorkletNodes} | WS: {rt.activeWebSockets}
                        </div>
                        <div>
                          Active TTS Gens: {micDiag.activeTtsGenerations} | Playback Sources: {rt.activePlaybackSources} | Pending Chunks: {rt.pendingAudioChunks}
                        </div>
                        <div>
                          Session ID: {sessionId ?? "—"} | Turn ID: {rt.currentTurnId} | Gen ID: {rt.currentGenerationId || "—"}
                        </div>
                        <div>
                          Duplicate Packets: {rt.duplicateAudioPackets} | Cancelled Gens: {micDiag.cancelledGenerations}
                        </div>
                      </>
                    );
                  })()}
                  <div>Microphone Device: {micDiag.deviceLabel}</div>
                  <div>Microphone Permission: {micDiag.permission}</div>
                  <div>Applied AEC: {String(micDiag.appliedAec)} | NS: {String(micDiag.appliedNs)} | AGC: {String(micDiag.appliedAgc)}</div>
                  <div>MediaStream Active: {String(micDiag.streamActive)}</div>
                  <div>Audio Track Enabled: {String(micDiag.trackEnabled)} | Muted: {String(micDiag.trackMuted)}</div>
                  <div>Audio Track Ready State: {micDiag.trackReadyState}</div>
                  <div>AudioContext State: {micDiag.audioCtxState}</div>
                  <div>Input Sample Rate: {micDiag.inputSampleRate} Hz | Output: {micDiag.outputSampleRate} Hz</div>
                  <div>Raw RMS: {micDiag.rawRms} | Noise Floor: {micDiag.noiseFloor} | Peak: {micDiag.peak} | dBFS: {micDiag.dbfs}</div>
                  <div>AudioWorklet Frames: {micDiag.workletFrames} | PCM Frames: {micDiag.pcmFrames}</div>
                  <div>WebSocket Frames Sent: {micDiag.wsFramesSent} | Backend Frames: {micDiag.backendFrames}</div>
                  <div>Backend Audio RMS: {micDiag.backendRms}</div>
                  <div>VAD Probability: {micDiag.vadProb} | VAD Threshold: {micDiag.vadThreshold}</div>
                  <div>Speech Detected: {String(micDiag.speechDetected)} | Duration: {micDiag.speechDurationMs} ms</div>
                  <div>Echo Protected: {String(micDiag.echoProtected)} | Speaker Verify: {micDiag.speakerVerification}</div>
                  <div>Rejected Noise Frames: {micDiag.rejectedNoiseFrames} | Rejected Echo Frames: {micDiag.rejectedEchoFrames}</div>
                  <div>STT Requests: {micDiag.sttRequests}</div>
                  <div>Last Transcription: {micDiag.lastTranscript || "—"}</div>
                  <div>Last Audio Error: {micDiag.lastAudioError || "none"}</div>
                </div>
                <button
                  type="button"
                  onClick={runFiveSecondVadBypass}
                  className="w-full py-1.5 rounded-lg border border-amber-500/40 text-amber-400 hover:bg-amber-500/10 font-medium"
                >
                  5s VAD Bypass → Direct Whisper
                </button>
                <label className="flex items-center gap-1.5 pt-1">
                  <input
                    type="checkbox"
                    checked={includeTranscriptExport}
                    onChange={(e) => setIncludeTranscriptExport(e.target.checked)}
                  />
                  Include transcripts in export
                </label>
                <button
                  type="button"
                  onClick={exportDiagnostics}
                  className="w-full mt-1 py-1.5 rounded-lg border border-border hover:bg-muted text-foreground font-medium"
                >
                  Export Diagnostic Logs
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
