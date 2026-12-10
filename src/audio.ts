import buzzProcessorUrl from './buzz-processor.js?url&no-inline';

export type Buzz = { pitch: number; level: number; inputLevel: number };

export function trumpetPitch(pitch: number, valveSteps: number) {
  if (!pitch) return 0;
  while (pitch < 165) pitch *= 2;
  return pitch * 2 ** (-valveSteps / 12);
}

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

  return {
    recording: recording.stream,
    setVolume(volume: number) {
      output.gain.setTargetAtTime(volume, context.currentTime, 0.02);
    },
    play({ level, pitch }: Buzz, valveSteps: number) {
      const now = context.currentTime;
      pitch = trumpetPitch(pitch, valveSteps);
      if (!pitch) {
        if (previousPitch) {
          envelope.gain.setTargetAtTime(0, now, 0.036);
          previousPitch = 0;
        }
        return;
      }

      if (!previousPitch) {
        oscillator.frequency.setValueAtTime(pitch, now);
      } else {
        oscillator.frequency.setTargetAtTime(pitch, now, 0.022);
      }
      previousPitch = pitch;

      const strength = Math.min(1, (level * 10) ** 0.58);
      brightness.frequency.setTargetAtTime(Math.max(pitch * 2, 650) + strength * 4400, now, 0.028);
      envelope.gain.setTargetAtTime(0.05 + strength * 0.4, now, 0.05);
    },
  };
}

export async function connectMicrophone(context: AudioContext, stream: MediaStream) {
  await context.audioWorklet.addModule(buzzProcessorUrl);

  const source = context.createMediaStreamSource(stream);
  const rumble = context.createBiquadFilter();
  rumble.type = 'highpass';
  rumble.frequency.value = 34;
  const lowpass = context.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 3600;

  const input = new AudioWorkletNode(context, 'buzz-processor', { numberOfOutputs: 0 });
  source.connect(rumble).connect(lowpass).connect(input);
  return input;
}
