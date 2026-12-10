class BuzzProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.rate = sampleRate / 4;
    this.minLag = Math.floor(this.rate / 850);
    this.maxLag = Math.ceil(this.rate / 65);
    this.window = Math.round(this.rate * 0.024);
    this.samples = new Float32Array(this.window + this.maxLag);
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
      if (this.count >= this.samples.length && (this.count - this.samples.length) % 192 === 0) {
        this.analyze();
      }
    }
    return true;
  }

  analyze() {
    const { samples, cursor, window, minLag, maxLag, correlation } = this;
    let power = 0;
    for (let i = 0; i < window; i++) {
      const current = samples[(cursor + maxLag + i) % samples.length];
      power += current * current;
    }
    const level = Math.sqrt(power / window);
    let pitch = 0;
    if (level > 0.003) {
      let best = 0;
      for (let lag = minLag - 1; lag <= maxLag; lag++) {
        let product = 0;
        let delayedPower = 0;
        for (let i = 0; i < window; i++) {
          const index = cursor + maxLag + i;
          const delayed = samples[(index - lag) % samples.length];
          product += samples[index % samples.length] * delayed;
          delayedPower += delayed * delayed;
        }
        correlation[lag] = product / Math.sqrt(power * delayedPower || 1);
        best = Math.max(best, correlation[lag]);
      }

      // Prefer the first peak close to the global maximum to avoid subharmonics.
      const threshold = Math.max(0.65, best * 0.91);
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
    this.port.postMessage({ level, pitch });
  }
}

registerProcessor('buzz-processor', BuzzProcessor);
