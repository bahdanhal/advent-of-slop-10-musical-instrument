class BuzzProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.rate = sampleRate / 4;
    this.minLag = Math.floor(this.rate / 850);
    this.maxLag = Math.ceil(this.rate / 65);
    this.window = Math.round(this.rate * 0.029);
    this.hop = Math.round(this.rate * 0.014);
    this.samples = new Float32Array(this.window + this.maxLag);
    this.analysis = new Float32Array(this.samples.length);
    this.pitch = 0;
    this.level = 0;
    this.missing = 0;
    this.correlation = new Float32Array(this.maxLag + 1);
    this.cursor = 0;
    this.count = 0;
    this.sum = 0;
    this.decimation = 0;
  }

  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!channel) return true;

    for (const sample of channel) {
      this.sum += sample;
      if (++this.decimation !== 4) continue;
      this.samples[this.cursor] = this.sum / 4;
      this.cursor = (this.cursor + 1) % this.samples.length;
      this.decimation = 0;
      this.sum = 0;
      this.count++;
      if (this.count >= this.samples.length && (this.count - this.samples.length) % this.hop === 0) {
        this.analyze();
      }
    }
    return true;
  }

  analyze() {
    const { samples, cursor, window, minLag, maxLag, correlation, analysis } = this;
    analysis.set(samples.subarray(cursor));
    analysis.set(samples.subarray(0, cursor), samples.length - cursor);
    let power = 0;
    for (let i = 0; i < window; i++) {
      const current = analysis[maxLag + i];
      power += current * current;
    }
    const level = Math.sqrt(power / window);
    let pitch = 0;
    // A sustained note can continue below the threshold used for a fresh attack.
    if (level > (this.pitch ? 0.0016 : 0.0028)) {
      let best = 0;
      for (let lag = minLag - 1; lag <= maxLag; lag++) {
        let product = 0;
        let delayedPower = 0;
        for (let i = 0; i < window; i++) {
          const index = maxLag + i;
          const delayed = analysis[index - lag];
          product += analysis[index] * delayed;
          delayedPower += delayed * delayed;
        }
        correlation[lag] = product / Math.sqrt(power * delayedPower || 1);
        best = Math.max(best, correlation[lag]);
      }

      // Prefer the first peak close to the global maximum to avoid subharmonics.
      const threshold = Math.max(this.pitch ? 0.52 : 0.65, best * 0.91);
      for (let lag = minLag; lag < maxLag; lag++) {
        const previous = correlation[lag - 1];
        const peak = correlation[lag];
        const next = correlation[lag + 1];
        if (peak < threshold || peak < previous || peak <= next) continue;
        const offset = 0.5 * (previous - next) / (previous - 2 * peak + next);
        pitch = this.rate / (lag + offset);
        break;
      }
    }
    if (pitch) {
      this.missing = 0;
      const nearPrevious = this.pitch && Math.abs(Math.log2(pitch / this.pitch)) < 0.12;
      this.pitch = nearPrevious ? this.pitch * 0.72 + pitch * 0.28 : pitch;
      this.level = this.level ? this.level * 0.75 + level * 0.25 : level;
    } else if (++this.missing >= (level > 0.0016 ? 8 : 6)) {
      // A brief rough patch in a lip buzz should not restart the note envelope.
      this.pitch = 0;
      this.level = 0;
    }
    this.port.postMessage({ level: this.level, pitch: this.pitch });
  }
}

registerProcessor('buzz-processor', BuzzProcessor);
