/**
 * Centralized AudioSessionManager & AudioPlaybackManager for FlexSpeak AI.
 * Guarantees:
 * - At most 1 active microphone stream, AudioWorkletNode, and WebSocket per call
 * - At most 1 active AI audio playback queue (stops Voice Preview / SpeechSynthesis)
 * - Generation-ID & audioChunkId deduplication to eliminate overlapping or replayed AI voices
 */

export interface AudioRuntimeCounters {
  activeMicStreams: number;
  activeWorkletNodes: number;
  activeWebSockets: number;
  activePlaybackSources: number;
  pendingAudioChunks: number;
  duplicateAudioPackets: number;
  currentTurnId: number;
  currentGenerationId: string;
}

export interface QueuedAudioChunk {
  turnId: number;
  generationId: string;
  audioChunkId: string;
  seq: number;
  audioBase64: string;
}

class AudioSessionManager {
  private micStreams = new Set<MediaStream>();
  private workletNodes = new Set<AudioWorkletNode>();
  private webSockets = new Set<WebSocket>();
  private activeSources = new Set<AudioBufferSourceNode>();
  private htmlAudioPlayers = new Set<HTMLAudioElement>();
  private queue: QueuedAudioChunk[] = [];
  private seenChunkIds = new Set<string>();

  private activeTurnId = 0;
  private activeGenerationId = "";
  private nextPlayTime = 0;
  private duplicatePackets = 0;
  private isPlayingHtmlFallback = false;

  registerMicStream(stream: MediaStream): void {
    // Enforce single active microphone stream
    for (const old of Array.from(this.micStreams)) {
      if (old !== stream) {
        old.getTracks().forEach((t) => t.stop());
        this.micStreams.delete(old);
      }
    }
    this.micStreams.add(stream);
  }

  unregisterMicStream(stream: MediaStream | null): void {
    if (!stream) return;
    stream.getTracks().forEach((t) => t.stop());
    this.micStreams.delete(stream);
  }

  registerWorklet(node: AudioWorkletNode): void {
    for (const old of Array.from(this.workletNodes)) {
      if (old !== node) {
        try {
          old.disconnect();
        } catch {
          // ignore
        }
        this.workletNodes.delete(old);
      }
    }
    this.workletNodes.add(node);
  }

  unregisterWorklet(node: AudioWorkletNode | null): void {
    if (!node) return;
    try {
      node.disconnect();
    } catch {
      // ignore
    }
    this.workletNodes.delete(node);
  }

  registerWebSocket(ws: WebSocket): void {
    for (const old of Array.from(this.webSockets)) {
      if (old !== ws) {
        try {
          old.onclose = null;
          old.close();
        } catch {
          // ignore
        }
        this.webSockets.delete(old);
      }
    }
    this.webSockets.add(ws);
  }

  unregisterWebSocket(ws: WebSocket | null): void {
    if (!ws) return;
    try {
      ws.onclose = null;
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close();
      }
    } catch {
      // ignore
    }
    this.webSockets.delete(ws);
  }

  stopAllExternalAudio(): void {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    for (const player of Array.from(this.htmlAudioPlayers)) {
      try {
        player.onended = null;
        player.onerror = null;
        player.pause();
        player.src = "";
      } catch {
        // ignore
      }
      this.htmlAudioPlayers.delete(player);
    }
    this.isPlayingHtmlFallback = false;
  }

  clearPlayback(newTurnId?: number, newGenerationId?: string): void {
    this.queue = [];
    this.nextPlayTime = 0;
    if (newTurnId !== undefined) this.activeTurnId = newTurnId;
    if (newGenerationId !== undefined) this.activeGenerationId = newGenerationId;

    for (const src of Array.from(this.activeSources)) {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {
        // ignore
      }
      this.activeSources.delete(src);
    }
    this.stopAllExternalAudio();
  }

  acceptChunk(chunk: QueuedAudioChunk): boolean {
    if (chunk.turnId < this.activeTurnId) return false;
    if (
      chunk.turnId === this.activeTurnId &&
      this.activeGenerationId &&
      chunk.generationId &&
      chunk.generationId !== this.activeGenerationId
    ) {
      // Newer generation supersedes older generation on same turn
      this.clearPlayback(chunk.turnId, chunk.generationId);
    } else if (chunk.turnId > this.activeTurnId) {
      this.clearPlayback(chunk.turnId, chunk.generationId);
    } else if (!this.activeGenerationId && chunk.generationId) {
      this.activeGenerationId = chunk.generationId;
    }

    if (chunk.audioChunkId && this.seenChunkIds.has(chunk.audioChunkId)) {
      this.duplicatePackets += 1;
      return false;
    }
    if (chunk.audioChunkId) {
      this.seenChunkIds.add(chunk.audioChunkId);
      if (this.seenChunkIds.size > 500) {
        const first = this.seenChunkIds.values().next().value;
        if (first) this.seenChunkIds.delete(first);
      }
    }

    this.queue.push(chunk);
    return true;
  }

  drainToAudioContext(
    audioCtx: AudioContext,
    onFirstStarted: (turnId: number) => void,
    onAllEnded: (turnId: number) => void
  ): boolean {
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    while (this.queue.length > 0) {
      const next = this.queue.shift()!;
      if (next.turnId < this.activeTurnId) continue;
      if (next.generationId && this.activeGenerationId && next.generationId !== this.activeGenerationId) {
        continue;
      }
      try {
        const bin = atob(next.audioBase64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        if (bytes.byteLength <= 44) continue;

        const view = new DataView(bytes.buffer);
        const sampleRate = view.getUint32(24, true) || 24000;
        const numSamples = Math.floor((bytes.byteLength - 44) / 2);
        if (numSamples <= 0) continue;

        const audioBuffer = audioCtx.createBuffer(1, numSamples, sampleRate);
        const channel = audioBuffer.getChannelData(0);
        for (let i = 0; i < numSamples; i++) {
          channel[i] = view.getInt16(44 + i * 2, true) / 32768.0;
        }

        const src = audioCtx.createBufferSource();
        src.buffer = audioBuffer;
        src.connect(audioCtx.destination);

        const startAt = Math.max(audioCtx.currentTime, this.nextPlayTime);
        this.nextPlayTime = startAt + audioBuffer.duration;
        this.activeSources.add(src);

        src.onended = () => {
          this.activeSources.delete(src);
          if (this.activeSources.size === 0 && this.queue.length === 0) {
            this.nextPlayTime = 0;
            onAllEnded(this.activeTurnId);
          }
        };

        if (next.seq === 0) {
          onFirstStarted(next.turnId);
        }
        src.start(startAt);
      } catch {
        this.queue.unshift(next);
        return false;
      }
    }
    return true;
  }

  playNextHtmlFallback(selectedSpeaker: string, onAllEnded: (turnId: number) => void): void {
    if (this.isPlayingHtmlFallback) return;
    const next = this.queue.shift();
    if (!next) {
      onAllEnded(this.activeTurnId);
      return;
    }
    if (next.turnId < this.activeTurnId) {
      this.playNextHtmlFallback(selectedSpeaker, onAllEnded);
      return;
    }
    this.isPlayingHtmlFallback = true;
    const audio = new Audio(`data:audio/wav;base64,${next.audioBase64}`);
    if (selectedSpeaker !== "default" && "setSinkId" in audio) {
      (audio as HTMLAudioElement & { setSinkId: (id: string) => Promise<void> })
        .setSinkId(selectedSpeaker)
        .catch(() => {});
    }
    this.htmlAudioPlayers.add(audio);
    audio.onended = () => {
      this.htmlAudioPlayers.delete(audio);
      this.isPlayingHtmlFallback = false;
      this.playNextHtmlFallback(selectedSpeaker, onAllEnded);
    };
    audio.onerror = () => {
      this.htmlAudioPlayers.delete(audio);
      this.isPlayingHtmlFallback = false;
      this.playNextHtmlFallback(selectedSpeaker, onAllEnded);
    };
    audio.play().catch(() => {
      this.htmlAudioPlayers.delete(audio);
      this.isPlayingHtmlFallback = false;
      this.playNextHtmlFallback(selectedSpeaker, onAllEnded);
    });
  }

  registerPreviewPlayer(audio: HTMLAudioElement): void {
    this.stopAllExternalAudio();
    this.htmlAudioPlayers.add(audio);
  }

  isPlaying(): boolean {
    return this.activeSources.size > 0 || this.isPlayingHtmlFallback;
  }

  resetAll(): void {
    this.clearPlayback(0, "");
    this.seenChunkIds.clear();
    this.duplicatePackets = 0;
    for (const s of Array.from(this.micStreams)) this.unregisterMicStream(s);
    for (const w of Array.from(this.workletNodes)) this.unregisterWorklet(w);
    for (const ws of Array.from(this.webSockets)) this.unregisterWebSocket(ws);
  }

  getCounters(): AudioRuntimeCounters {
    return {
      activeMicStreams: this.micStreams.size,
      activeWorkletNodes: this.workletNodes.size,
      activeWebSockets: this.webSockets.size,
      activePlaybackSources: this.activeSources.size + this.htmlAudioPlayers.size,
      pendingAudioChunks: this.queue.length,
      duplicateAudioPackets: this.duplicatePackets,
      currentTurnId: this.activeTurnId,
      currentGenerationId: this.activeGenerationId,
    };
  }
}

export const audioSessionManager = new AudioSessionManager();
