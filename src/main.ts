import './style.css';
import { connectMicrophone, createTrumpet, type Buzz } from './audio';

const app = document.querySelector<HTMLElement>('#app');
if (!app) throw new Error('Missing #app');

app.innerHTML = `
  <div class="shell">
    <section class="intro" aria-labelledby="title">
      <h1 id="title">Trumpet<span>.</span></h1>
      <p class="lead">Buzz your lips.<br>Play the trumpet.</p>
      <p class="instructions">Press your lips lightly together and blow so they vibrate. Change the pitch of your buzz to play different notes.</p>
      <button class="primary" id="mic" type="button"><span class="mic-icon" aria-hidden="true"></span><span id="mic-label">Turn on microphone</span></button>
      <p class="privacy">Audio stays in your browser. Use headphones to avoid feedback.</p>
    </section>
    <section class="instrument" aria-label="Trumpet controls">
      <div class="stage" role="img" aria-label="Brass trumpet viewed from the side and slightly above"><img class="instrument-image" src="${import.meta.env.BASE_URL}trumpet.webp" alt=""></div>
      <div class="display">
        <p class="status" id="status" role="status">Microphone off</p>
        <div class="signal" id="signal" aria-hidden="true">${'<i></i>'.repeat(19)}</div>
        <output id="note" aria-label="Note">—</output>
      </div>
      <div class="controls">
        <label class="volume">Volume <input id="volume" type="range" min="0" max="1" value=".8" step=".01"></label>
        <button class="record" id="record" type="button" disabled><span aria-hidden="true"></span><b>Record</b></button>
      </div>
      <div class="take" id="take" hidden><label for="playback">Your recording</label><audio id="playback" controls preload="metadata"></audio></div>
    </section>
  </div>
`;

const mic = document.querySelector<HTMLButtonElement>('#mic')!;
const micLabel = document.querySelector('#mic-label')!;
const status = document.querySelector('#status')!;
const note = document.querySelector<HTMLOutputElement>('#note')!;
const signal = document.querySelector('#signal')!;
const stage = document.querySelector<HTMLElement>('.stage')!;
let moveTrumpet: ((strength: number) => void) | undefined;
void import('./trumpet-stage').then(({ mountTrumpetStage }) => {
  moveTrumpet = mountTrumpetStage(stage);
}).catch(error => console.warn('3D trumpet unavailable', error));
const bars = Array.from(signal.querySelectorAll('i'));
const volume = document.querySelector<HTMLInputElement>('#volume')!;
const record = document.querySelector<HTMLButtonElement>('#record')!;
const recordLabel = record.querySelector('b')!;
const take = document.querySelector<HTMLElement>('#take')!;
const playback = document.querySelector<HTMLAudioElement>('#playback')!;
const notes = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

type Session = {
  context: AudioContext;
  stream: MediaStream;
  trumpet: ReturnType<typeof createTrumpet>;
  input: AudioWorkletNode;
};
let session: Session | undefined;
let recorder: MediaRecorder | undefined;
let recordingUrl: string | undefined;
let misses = 0;
let lastPaint = 0;

function showSignal({ level, pitch }: Buzz) {
  misses = pitch ? 0 : misses + 1;
  const active = Boolean(pitch) || (misses < 2 && signal.classList.contains('playing'));
  const nextStatus = active ? 'Trumpet playing' : 'Listening for a buzz';
  if (status.textContent !== nextStatus) status.textContent = nextStatus;
  signal.classList.toggle('playing', active);
  if (!active) note.value = '—';
  if (pitch) {
    while (pitch < 165) pitch *= 2;
    const midi = Math.round(69 + 12 * Math.log2(pitch / 440));
    const name = `${notes[midi % 12]}${Math.floor(midi / 12) - 1}`;
    if (note.value !== name) note.value = name;
  }

  const now = performance.now();
  if (now - lastPaint < 35) return;
  lastPaint = now;
  const strength = active ? Math.min(1, 0.12 + level * 8) : 0;
  moveTrumpet?.(active ? .58 + strength * .42 : 0);
  bars.forEach((bar, i) => {
    const shape = Math.sin((i + 1) * Math.PI / (bars.length + 1)) ** 0.7;
    const motion = 0.35 + 0.65 * Math.abs(Math.sin(now / 83 + i * 0.61));
    bar.style.height = `${4 + 39 * strength * shape * motion}px`;
  });
}

async function stop() {
  const current = session;
  if (!current) return;
  session = undefined;
  mic.disabled = true;
  if (recorder?.state === 'recording') recorder.stop();
  current.stream.getTracks().forEach(track => track.stop());
  current.input.port.close();
  await current.context.close();
  showSignal({ level: 0, pitch: 0 });
  signal.classList.remove('playing');
  bars.forEach(bar => bar.style.removeProperty('height'));
  moveTrumpet?.(0);
  note.value = '—';
  status.textContent = 'Microphone off';
  micLabel.textContent = 'Turn on microphone';
  mic.classList.remove('listening');
  record.disabled = true;
  mic.disabled = false;
}

mic.addEventListener('click', async () => {
  if (session) {
    await stop();
    return;
  }

  if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext) {
    status.textContent = 'Microphone access is unavailable in this browser.';
    return;
  }

  mic.disabled = true;
  status.textContent = 'Waiting for microphone permission…';
  let context: AudioContext | undefined;
  let stream: MediaStream | undefined;
  try {
    context = new AudioContext({ latencyHint: 'interactive' });
    await context.resume();
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, autoGainControl: false, noiseSuppression: false, echoCancellation: true },
    });
    const input = await connectMicrophone(context, stream);
    const trumpet = createTrumpet(context);
    trumpet.setVolume(volume.valueAsNumber);
    session = { context, stream, trumpet, input };
    misses = 0;
    input.port.onmessage = ({ data }: MessageEvent<Buzz>) => {
      if (session?.input !== input) return;
      trumpet.play(data);
      showSignal(data);
    };
    stream.getAudioTracks()[0]?.addEventListener('ended', () => {
      if (session?.input === input) void stop();
    });
    status.textContent = 'Listening for a buzz';
    micLabel.textContent = 'Turn off microphone';
    mic.classList.add('listening');
    record.hidden = typeof MediaRecorder === 'undefined';
    record.disabled = Boolean(recorder);
  } catch (error) {
    stream?.getTracks().forEach(track => track.stop());
    if (context && context.state !== 'closed') await context.close();
    const messages: Record<string, string> = {
      NotAllowedError: 'Allow microphone access in your browser settings and try again.',
      NotFoundError: 'No microphone found.',
      NotReadableError: 'Could not read audio from the microphone.',
    };
    const detail = error instanceof DOMException ? messages[error.name] : undefined;
    status.textContent = detail ?? 'Could not start the microphone. Try again.';
  } finally {
    mic.disabled = false;
  }
});

volume.addEventListener('input', () => session?.trumpet.setVolume(volume.valueAsNumber));

record.addEventListener('click', () => {
  if (!session) return;
  if (recorder?.state === 'recording') {
    record.disabled = true;
    recorder.stop();
    return;
  }

  try {
    playback.pause();
    const current = new MediaRecorder(session.trumpet.recording);
    const chunks: Blob[] = [];
    let failed = false;
    current.addEventListener('dataavailable', event => {
      if (event.data.size) chunks.push(event.data);
    });
    current.addEventListener('error', () => { failed = true; });
    current.addEventListener('stop', () => {
      if (recorder !== current) return;
      recorder = undefined;
      record.classList.remove('recording');
      recordLabel.textContent = 'Record';
      record.disabled = !session;
      if (failed || !chunks.length) {
        status.textContent = 'Could not save the recording.';
        return;
      }
      if (recordingUrl) URL.revokeObjectURL(recordingUrl);
      recordingUrl = URL.createObjectURL(new Blob(chunks, { type: current.mimeType || chunks[0]?.type }));
      playback.src = recordingUrl;
      take.hidden = false;
    });
    current.start(1000);
    recorder = current;
    record.classList.add('recording');
    recordLabel.textContent = 'Stop recording';
  } catch {
    status.textContent = 'Could not start recording.';
  }
});
