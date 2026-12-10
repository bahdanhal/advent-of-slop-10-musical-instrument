export type Buzz = { pitch: number; level: number };

const harmonics = [0, 0.46, 0.71, 0.94, 0.7, 0.38, 0.25, 0.24, 0.14, 0.09, 0.1, 0.06, 0.035];

export function createTrumpet(context: AudioContext) {
  const oscillator = context.createOscillator();
  oscillator.setPeriodicWave(context.createPeriodicWave(
    new Float32Array(harmonics.length), Float32Array.from(harmonics),
  ));

  const brightness = context.createBiquadFilter();
  brightness.type = 'lowpass';
  brightness.Q.value = 0.45;

  const envelope = context.createGain();
  envelope.gain.value = 0;

  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -16;
  compressor.ratio.value = 4;
  const output = context.createGain();
  output.gain.value = 0.8;
  const recording = context.createMediaStreamDestination();

  oscillator.connect(brightness).connect(envelope).connect(compressor);
  compressor.connect(output).connect(context.destination);
  compressor.connect(recording);
  oscillator.start();

  let previousPitch = 0;
  let missedFrames = 0;

  return {
    recording: recording.stream,
    setVolume(volume: number) {
      output.gain.setTargetAtTime(volume, context.currentTime, 0.02);
    },
    play({ level, pitch }: Buzz) {
      const now = context.currentTime;
      if (!pitch) {
        if (++missedFrames >= 2) {
          envelope.gain.setTargetAtTime(0, now, 0.032);
          previousPitch = 0;
        }
        return;
      }

      missedFrames = 0;
      // Keep the output in a playable register while preserving intervals and bends.
      while (pitch < 165) pitch *= 2;
      if (!previousPitch) {
        oscillator.frequency.setValueAtTime(pitch, now);
      } else {
        oscillator.frequency.setTargetAtTime(pitch, now, 0.022);
      }
      previousPitch = pitch;

      const strength = Math.min(1, Math.max(0, (level - 0.003) * 11) ** 0.58);
      brightness.frequency.setTargetAtTime(Math.max(pitch * 2, 650) + strength * 4400, now, 0.028);
      envelope.gain.setTargetAtTime(0.05 + strength * 0.4, now, 0.018);
    },
  };
}

export async function connectMicrophone(context: AudioContext, stream: MediaStream) {
  await context.audioWorklet.addModule(import.meta.env.BASE_URL + 'buzz-processor.js');

  const source = context.createMediaStreamSource(stream);
  const rumble = context.createBiquadFilter();
  rumble.type = 'highpass';
  rumble.frequency.value = 50;
  const lowpass = context.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 3600;

  const input = new AudioWorkletNode(context, 'buzz-processor', { numberOfOutputs: 0 });
  source.connect(rumble).connect(lowpass).connect(input);
  return input;
}
