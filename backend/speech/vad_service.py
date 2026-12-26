"""Adaptive Voice Activity Detection (VAD) combining Silero VAD ONNX, energy calibration, and playback-aware barge-in."""

from __future__ import annotations

from collections import deque
import time
import numpy as np

from backend.speech.providers import VADProvider

_SILERO_MODEL = None


def _get_silero_model():
    global _SILERO_MODEL
    if _SILERO_MODEL is None:
        from faster_whisper import vad as fw_vad
        _SILERO_MODEL = fw_vad.get_vad_model()
    return _SILERO_MODEL


class AdaptiveSmartVAD(VADProvider):
    """Frame-level VAD for 16kHz PCM16 audio:
    - Neural Silero VAD ONNX (512-sample / 32ms streaming windows with persistent LSTM state)
    - Adaptive ambient noise floor calibration (distinguishes fan/hum from speech)
    - 300ms circular speech pre-buffer
    - Playback-aware barge-in with sustained speech gating + 300ms echo-tail cooldown
    - Thinking pause tolerance (1500-2500ms, up to 4000ms) for learners forming sentences
    - Automatic inactivity prompts DISABLED by default
    """

    def __init__(
        self,
        base_threshold: float = 0.005,
        normal_silence_ms: int = 900,
        thinking_silence_ms: int = 2000,
        max_hesitation_ms: int = 4000,
        prolonged_silence_ms: int = 10000,
        enable_inactivity_prompt: bool = False,
        sample_rate: int = 16000,
        pre_buffer_ms: int = 300,
        threshold: float | None = None,
        silence_ms: int | None = None,
        use_silero: bool = True,
        silero_threshold: float = 0.60,
        barge_in_silero_threshold: float = 0.72,
    ) -> None:
        self.base_threshold = threshold if threshold is not None else base_threshold
        self.normal_silence_ms = silence_ms if silence_ms is not None else normal_silence_ms
        self.thinking_silence_ms = silence_ms if silence_ms is not None else thinking_silence_ms
        self.max_hesitation_ms = max_hesitation_ms
        self.prolonged_silence_ms = prolonged_silence_ms
        self.enable_inactivity_prompt = enable_inactivity_prompt
        self.sample_rate = sample_rate
        self.use_silero = use_silero
        self.silero_threshold = silero_threshold
        self.barge_in_silero_threshold = barge_in_silero_threshold

        self._pre_buffer_max_bytes = int(sample_rate * 2 * (pre_buffer_ms / 1000.0))
        self._pre_buffer: deque[bytes] = deque()
        self._pre_buffer_bytes = 0

        # Streaming Silero ONNX state (512 samples + 64 context samples)
        self._silero = _get_silero_model() if use_silero else None
        self._silero_h = np.zeros((1, 1, 128), dtype=np.float32)
        self._silero_c = np.zeros((1, 1, 128), dtype=np.float32)
        self._silero_ctx = np.zeros((64,), dtype=np.float32)
        self._silero_accum = np.zeros((0,), dtype=np.float32)
        self._last_silero_prob = 0.0

        self.noise_floor = 0.002
        self.speech_active = False
        self.speech_duration_ms = 0.0
        self.speech_frames = 0
        self.total_utterance_frames = 0
        self.silence_acc_ms = 0.0
        self.last_speech_perf = 0.0
        self.idle_silence_ms = 0.0
        self.prolonged_notified = False
        self.semantic_extended = False
        self.semantic_checked = False
        self.buffer = bytearray()

        # Playback-aware barge-in & echo-tail cooldown
        self._was_ai_speaking = False
        self._echo_cooldown_until = 0.0
        self._barge_in_streak = 0
        self.rejected_noise_frames = 0
        self.rejected_echo_frames = 0

    def _reset_silero_state(self) -> None:
        self._silero_h.fill(0.0)
        self._silero_c.fill(0.0)
        self._silero_ctx.fill(0.0)
        self._silero_accum = np.zeros((0,), dtype=np.float32)
        self._last_silero_prob = 0.0

    def _run_silero_streaming(self, samples: np.ndarray) -> float:
        if self._silero is None or len(samples) == 0:
            return self._last_silero_prob
        self._silero_accum = np.concatenate([self._silero_accum, samples])
        max_prob = self._last_silero_prob
        updated = False
        while len(self._silero_accum) >= 512:
            frame = self._silero_accum[:512]
            self._silero_accum = self._silero_accum[512:]
            inp = np.concatenate([self._silero_ctx, frame]).reshape(1, 576).astype(np.float32)
            out, self._silero_h, self._silero_c = self._silero.session.run(
                None,
                {"input": inp, "h": self._silero_h, "c": self._silero_c},
            )
            self._silero_ctx = frame[-64:].copy()
            prob = float(np.asarray(out).reshape(-1)[0])
            if not updated:
                max_prob = prob
                updated = True
            else:
                max_prob = max(max_prob, prob)
        if updated:
            self._last_silero_prob = max_prob
        return self._last_silero_prob

    def reset_utterance(self) -> None:
        self.speech_active = False
        self.speech_duration_ms = 0.0
        self.speech_frames = 0
        self.total_utterance_frames = 0
        self.silence_acc_ms = 0.0
        self.semantic_extended = False
        self.semantic_checked = False
        self._barge_in_streak = 0
        self.buffer.clear()

    def extend_silence_for_incomplete_thought(self) -> None:
        self.semantic_extended = True

    def peek_buffer_bytes(self) -> bytes:
        return bytes(self.buffer)

    def reset_all(self) -> None:
        self.reset_utterance()
        self._pre_buffer.clear()
        self._pre_buffer_bytes = 0
        self.idle_silence_ms = 0.0
        self.prolonged_notified = False
        self._reset_silero_state()

    def _effective_threshold(self) -> float:
        return max(self.base_threshold, min(0.025, self.noise_floor * 1.8))

    def _target_silence_ms(self) -> int:
        if self.semantic_extended:
            return self.max_hesitation_ms
        if self.speech_duration_ms < 1200:
            return min(self.max_hesitation_ms, self.thinking_silence_ms)
        return self.normal_silence_ms

    def process_chunk(self, pcm16_bytes: bytes, ai_speaking: bool = False) -> dict:
        if not pcm16_bytes:
            return {
                "is_speech": False,
                "speech_started": False,
                "rms": 0.0,
                "vad_prob": 0.0,
                "vad_threshold": self._effective_threshold(),
                "speech_duration_ms": 0.0,
                "utterance": None,
                "prolonged_silence": False,
                "silence_acc_ms": 0.0,
            }

        now = time.perf_counter()
        if self._was_ai_speaking and not ai_speaking:
            self._echo_cooldown_until = now + 0.30
        self._was_ai_speaking = ai_speaking
        playback_protected = ai_speaking or (now < self._echo_cooldown_until)

        samples = np.frombuffer(pcm16_bytes, dtype=np.int16).astype(np.float32) / 32768.0
        rms = float(np.sqrt(np.mean(samples * samples))) if len(samples) > 0 else 0.0
        chunk_ms = (len(samples) / float(self.sample_rate)) * 1000.0

        silero_prob = self._run_silero_streaming(samples) if self.use_silero else 0.0
        energy_thresh = self._effective_threshold() * (2.6 if playback_protected else 1.0)
        if playback_protected:
            energy_thresh = max(energy_thresh, 0.032)

        if self.use_silero:
            prob_thresh = self.barge_in_silero_threshold if playback_protected else self.silero_threshold
            raw_speech = (silero_prob >= prob_thresh) and (rms >= energy_thresh)
            if playback_protected and not self.speech_active:
                if raw_speech:
                    self._barge_in_streak += 1
                else:
                    if silero_prob >= 0.45 and rms >= self._effective_threshold():
                        self.rejected_echo_frames += 1
                    self._barge_in_streak = 0
                is_speech = self._barge_in_streak >= 4  # ~80-120ms sustained speech to barge in
            else:
                self._barge_in_streak = 0
                is_speech = raw_speech
                if not is_speech and rms >= self._effective_threshold() and silero_prob < prob_thresh:
                    self.rejected_noise_frames += 1
            vad_prob = round(silero_prob, 3)
        else:
            is_speech = rms >= energy_thresh
            vad_prob = min(1.0, round(rms / max(1e-5, energy_thresh * 1.4), 3))

        speech_started = False
        completed_utterance: bytes | None = None
        prolonged_silence = False

        if not self.speech_active and not is_speech:
            # Adapt ambient noise floor only on non-speech frames when AI is silent
            if not playback_protected and (not self.use_silero or silero_prob < 0.25):
                self.noise_floor = 0.95 * self.noise_floor + 0.05 * min(rms, 0.03)
            self._pre_buffer.append(pcm16_bytes)
            self._pre_buffer_bytes += len(pcm16_bytes)
            while self._pre_buffer_bytes > self._pre_buffer_max_bytes and self._pre_buffer:
                removed = self._pre_buffer.popleft()
                self._pre_buffer_bytes -= len(removed)

            if self.enable_inactivity_prompt and not ai_speaking:
                self.idle_silence_ms += chunk_ms
                if self.idle_silence_ms >= self.prolonged_silence_ms and not self.prolonged_notified:
                    prolonged_silence = True
                    self.prolonged_notified = True

        elif is_speech:
            self.idle_silence_ms = 0.0
            self.prolonged_notified = False
            if not self.speech_active:
                self.speech_active = True
                speech_started = True
                for pre in self._pre_buffer:
                    self.buffer.extend(pre)
                self._pre_buffer.clear()
                self._pre_buffer_bytes = 0
            self.speech_duration_ms += chunk_ms
            self.speech_frames += 1
            self.total_utterance_frames += 1
            self.silence_acc_ms = 0.0
            self.last_speech_perf = time.perf_counter()
            self.buffer.extend(pcm16_bytes)

        needs_semantic_check = False
        if self.speech_active and not is_speech:
            self.buffer.extend(pcm16_bytes)
            self.total_utterance_frames += 1
            self.silence_acc_ms += chunk_ms
            if self.silence_acc_ms >= 750 and not self.semantic_checked:
                self.semantic_checked = True
                needs_semantic_check = True
            if self.silence_acc_ms >= self._target_silence_ms():
                # Require >= 200ms speech & >= 6 frames so short words ("Yes", "No") pass while clicks are rejected
                if (
                    self.speech_duration_ms >= 200
                    and self.speech_frames >= 6
                    and len(self.buffer) >= int(self.sample_rate * 2 * 0.28)
                ):
                    completed_utterance = bytes(self.buffer)
                self.reset_utterance()

        return {
            "is_speech": is_speech,
            "speech_started": speech_started,
            "rms": round(rms, 5),
            "noise_floor": round(self.noise_floor, 5),
            "vad_prob": vad_prob,
            "vad_threshold": round(energy_thresh, 5),
            "speech_duration_ms": round(self.speech_duration_ms, 1),
            "rejected_noise_frames": self.rejected_noise_frames,
            "rejected_echo_frames": self.rejected_echo_frames,
            "echo_protected": playback_protected,
            "utterance": completed_utterance,
            "needs_semantic_check": needs_semantic_check,
            "prolonged_silence": prolonged_silence,
            "silence_acc_ms": round(self.silence_acc_ms, 1),
            "t0_speech_end": self.last_speech_perf,
        }


EnergyVAD = AdaptiveSmartVAD
