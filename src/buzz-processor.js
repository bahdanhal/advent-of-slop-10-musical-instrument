function pitchesMatch(first, second) {
  return first && second && Math.abs(Math.log2(first / second)) < .14;
}

class BuzzProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.rate = sampleRate / 4;
    this.minLag = Math.floor(this.rate / 850);
    this.maxLag = Math.ceil(this.rate / 42);
    this.window = Math.round(this.rate * 0.033);
    this.hop = Math.round(this.rate * 0.014);
    this.samples = new Float32Array(this.window + this.maxLag);
    this.raw = new Float32Array(this.samples.length);
    this.analysis = new Float32Array(this.samples.length);
    this.correlation = new Float32Array(this.maxLag + 1);
    this.filterWeight = 1 - Math.exp(-2 * Math.PI * 620 / this.rate);
    this.lowBand = 0;
    this.pitch = 0;
    this.level = 0;
    this.floor = 0.00025;
    this.missing = 0;
    this.unsteady = 0;
    this.candidate = 0;
    this.candidateFrames = 0;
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
      const average = this.sum / 4;
      this.lowBand += (average - this.lowBand) * this.filterWeight;
      this.raw[this.cursor] = average;
      this.samples[this.cursor] = this.lowBand * .88 + average * .12;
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

  findPitch(power) {
    const { analysis, correlation, minLag, maxLag, window } = this;
    for (let lag = minLag - 1; lag <= maxLag; lag++) {
      let product = 0;
      let delayedPower = 0;
      for (let i = maxLag; i < maxLag + window; i++) {
        const delayed = analysis[i - lag];
        product += analysis[i] * delayed;
        delayedPower += delayed * delayed;
      }
      correlation[lag] = product / Math.sqrt(power * delayedPower || 1);
    }

    let best = 0;
    for (let lag = minLag; lag < maxLag; lag++) {
      const peak = correlation[lag];
      if (peak >= correlation[lag - 1] && peak > correlation[lag + 1]) best = Math.max(best, peak);
    }
    const threshold = Math.max(.34, best * .89);
    for (let lag = minLag; lag < maxLag; lag++) {
      const previous = correlation[lag - 1];
      const peak = correlation[lag];
      const next = correlation[lag + 1];
      if (peak < threshold || peak < previous || peak <= next) continue;
      const offset = .5 * (previous - next) / (previous - 2 * peak + next);
      return { pitch: this.rate / (lag + offset), confidence: peak };
    }
    return { pitch: 0, confidence: best };
  }

  analyze() {
    const { samples, raw, cursor, window, maxLag, analysis } = this;
    analysis.set(samples.subarray(cursor));
    analysis.set(samples.subarray(0, cursor), samples.length - cursor);
    let power = 0;
    let rawPower = 0;
    let rawIndex = (cursor + maxLag) % samples.length;
    for (let i = maxLag; i < analysis.length; i++) {
      power += analysis[i] * analysis[i];
      rawPower += raw[rawIndex] * raw[rawIndex];
      if (++rawIndex === samples.length) rawIndex = 0;
    }

    const level = Math.sqrt(power / window);
    const inputLevel = Math.sqrt(rawPower / window);
    const tonalShare = power / (rawPower || 1);
    const inNoiseFloor = level < Math.max(.00085, this.floor * 1.65);
    const estimate = level < .00065 ? { pitch: 0, confidence: 0 } : this.findPitch(power);
    const clear = estimate.pitch && estimate.confidence >= .59;
    const weak = !inNoiseFloor && estimate.pitch && estimate.confidence >= .41 && tonalShare >= .24;

    const viable = clear || weak;
    const candidateIsStable = viable && this.candidate && Math.abs(Math.log2(estimate.pitch / this.candidate)) < .045;
    this.candidateFrames = candidateIsStable ? this.candidateFrames + 1 : Number(Boolean(viable));
    this.candidate = viable ? estimate.pitch : 0;

    // Windows that straddle two notes can appear pitched at a third frequency.
    const clearChange = clear && (!this.pitch || pitchesMatch(this.pitch, estimate.pitch) || this.candidateFrames >= 2);
    if (clearChange || (!this.pitch && this.candidateFrames >= 3)) {
      this.pitch = pitchesMatch(this.pitch, estimate.pitch)
        ? this.pitch * .7 + estimate.pitch * .3
        : estimate.pitch;
      this.missing = this.unsteady = 0;
    } else if (this.pitch && weak && pitchesMatch(this.pitch, estimate.pitch)) {
      this.missing = this.unsteady = 0;
    } else if (this.pitch && !inNoiseFloor && tonalShare > .29 && ++this.unsteady <= 17) {
      // Keep the last clear note through an airy stretch with low-frequency energy.
      this.missing = 0;
    } else if (this.pitch && ++this.missing >= 7) {
      this.pitch = this.missing = this.unsteady = 0;
    }

    if (!this.pitch && !weak && estimate.confidence < .38) {
      this.floor += (Math.min(level, .004) - this.floor) * .035;
    }

    // Let rough parts of the buzz shape the volume even when pitch is being held.
    if (!this.pitch) this.level = 0;
    else this.level += (inputLevel - this.level) * (inputLevel > this.level ? .34 : .17);
    this.port.postMessage({ level: this.level, inputLevel, pitch: this.pitch });
  }
}

registerProcessor('buzz-processor', BuzzProcessor);
