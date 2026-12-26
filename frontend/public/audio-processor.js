class FlexSpeakAudioProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._targetRate = 16000;
    this._frameSamples = 320; // 20ms at 16kHz = 640 bytes
    this._buf = [];
    this._phase = 0;
    this._workletFrames = 0;
    this._frameSeq = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0] || input[0].length === 0) {
      return true;
    }

    const channel = input[0];
    this._workletFrames += 1;

    // Measure raw microphone signal before resampling
    let rawSumSq = 0;
    let rawPeak = 0;
    for (let i = 0; i < channel.length; i++) {
      const s = channel[i];
      const abs = Math.abs(s);
      if (abs > rawPeak) rawPeak = abs;
      rawSumSq += s * s;
    }
    const rawRms = Math.sqrt(rawSumSq / channel.length);
    const dbfs = rawRms > 1e-7 ? 20 * Math.log10(rawRms) : -100;

    // Fractional phase linear interpolation resampling to 16kHz mono
    const ratio = sampleRate / this._targetRate;
    let pos = this._phase;
    while (pos < channel.length) {
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const s0 = channel[idx];
      const s1 = idx + 1 < channel.length ? channel[idx + 1] : s0;
      this._buf.push(s0 + (s1 - s0) * frac);
      pos += ratio;
    }
    this._phase = pos - channel.length;

    while (this._buf.length >= this._frameSamples) {
      const frame = this._buf.splice(0, this._frameSamples);
      const pcm16 = new Int16Array(frame.length);
      for (let j = 0; j < frame.length; j++) {
        const clamped = Math.max(-1, Math.min(1, frame[j]));
        pcm16[j] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
      }
      this._frameSeq += 1;
      this.port.postMessage(
        {
          frameSeq: this._frameSeq,
          pcm16: pcm16.buffer,
          rawRms,
          peak: rawPeak,
          dbfs,
          workletFrames: this._workletFrames,
          inputSampleRate: sampleRate,
        },
        [pcm16.buffer]
      );
    }

    return true;
  }
}

registerProcessor("flexspeak-audio-processor", FlexSpeakAudioProcessor);
