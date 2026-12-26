/**
 * Synchronizes spoken AI audio playback with progressive question captions
 * using AudioContext.currentTime and per-chunk word timings.
 */

export interface WordTiming {
  word: string;
  startSec: number;
  endSec: number;
}

export interface SyncedCaptionChunk {
  sessionId: number;
  questionId: number;
  generationId: string;
  chunkId: string;
  seq: number;
  text: string;
  audioDuration: number;
  wordTimings: WordTiming[];
  startAudioTime: number;
}

export class SpeechCaptionSyncManager {
  private chunks: SyncedCaptionChunk[] = [];
  private activeGenerationId = "";
  private activeQuestionId: number | string = "";
  private rafId: number | null = null;
  private audioCtx: AudioContext | null = null;
  private onCaptionUpdate: ((text: string) => void) | null = null;
  private lastEmitted = "";
  private completedText = "";

  bind(audioCtx: AudioContext, onUpdate: (text: string) => void): void {
    this.audioCtx = audioCtx;
    this.onCaptionUpdate = onUpdate;
  }

  reset(newGenerationId = "", newQuestionId: number | string = ""): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.chunks = [];
    this.activeGenerationId = newGenerationId;
    this.activeQuestionId = newQuestionId;
    this.lastEmitted = "";
    this.completedText = "";
    this.onCaptionUpdate?.("");
  }

  scheduleChunk(chunk: SyncedCaptionChunk): void {
    if (this.activeGenerationId && chunk.generationId !== this.activeGenerationId) {
      this.reset(chunk.generationId, chunk.questionId);
    } else if (!this.activeGenerationId) {
      this.activeGenerationId = chunk.generationId;
      this.activeQuestionId = chunk.questionId;
    }

    // Build weighted word timings fallback if backend didn't supply them
    let timings = chunk.wordTimings;
    if (!timings || timings.length === 0) {
      const words = chunk.text.split(/\s+/).filter(Boolean);
      const dur = Math.max(0.2, chunk.audioDuration || words.length * 0.35);
      const weights = words.map((w) => Math.max(1.5, w.length));
      const total = weights.reduce((a, b) => a + b, 0) || 1;
      let cursor = 0;
      timings = words.map((w, i) => {
        const d = (weights[i] / total) * dur;
        const item = { word: w, startSec: cursor, endSec: cursor + d };
        cursor += d;
        return item;
      });
    }

    if (this.chunks.some((c) => c.chunkId === chunk.chunkId)) {
      return;
    }
    this.chunks.push({ ...chunk, wordTimings: timings });
    this.chunks.sort((a, b) => a.seq - b.seq);
    this.ensureLoop();
  }

  markPlaybackCompleted(): void {
    if (this.chunks.length > 0) {
      this.completedText = this.chunks.map((c) => c.text.trim()).join(" ").trim();
      this.lastEmitted = this.completedText;
      this.onCaptionUpdate?.(this.completedText);
    }
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private ensureLoop(): void {
    if (this.rafId !== null) return;
    const tick = () => {
      if (!this.audioCtx || this.chunks.length === 0) {
        this.rafId = null;
        return;
      }
      const now = this.audioCtx.currentTime;
      const visibleParts: string[] = [];

      for (const chunk of this.chunks) {
        if (now < chunk.startAudioTime) {
          continue;
        }
        const elapsed = now - chunk.startAudioTime;
        if (elapsed >= chunk.audioDuration) {
          visibleParts.push(chunk.text.trim());
        } else {
          const wordsShown = chunk.wordTimings
            .filter((wt) => elapsed >= wt.startSec)
            .map((wt) => wt.word);
          if (wordsShown.length > 0) {
            visibleParts.push(wordsShown.join(" "));
          }
        }
      }

      const nextText = visibleParts.join(" ").trim();
      if (nextText !== this.lastEmitted) {
        this.lastEmitted = nextText;
        this.onCaptionUpdate?.(nextText);
      }

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }
}
