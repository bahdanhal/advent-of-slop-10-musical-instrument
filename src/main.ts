import './style.css';
import { connectMicrophone, createTrumpet, trumpetPitch, type Buzz } from './audio';

const app = document.querySelector<HTMLElement>('#app');
if (!app) throw new Error('Missing #app');

app.innerHTML = `
  <div class="shell">
    <header class="game-header">
      <div>
        <h1>Trumpet</h1>
        <p>Press your lips together and go <strong>bzzzz</strong>.</p>
      </div>
      <button class="primary" id="mic" type="button"><span class="mic-icon" aria-hidden="true"></span><span id="mic-label">Turn on microphone</span></button>
    </header>
    <section class="instrument" aria-label="Trumpet controls">
      <div class="stage">
        <img class="instrument-image" src="${import.meta.env.BASE_URL}stage.webp" alt="A crowd on the left faces a brass trumpet on a raised stage to the right">
        <label class="crowd-level">Crowd <meter min="0" max="100" value="0"></meter></label>
      </div>
      <div class="display">
        <p class="status" id="status" role="status">Microphone off</p>
        <div class="signal" id="signal" aria-hidden="true">${'<i></i>'.repeat(19)}</div>
        <output id="note" aria-label="Note">—</output>
      </div>
      <div class="controls">
        <div class="valves" role="group" aria-label="Trumpet valves">
          ${[1, 2, 3].map(key => `<button class="valve" type="button" aria-label="Valve ${key}" aria-keyshortcuts="${key}" aria-pressed="false">${key}</button>`).join('')}
        </div>
        <label class="volume">Volume <input id="volume" type="range" min="0" max="1" value=".8" step=".01"></label>
        <button class="record" id="record" type="button" disabled><span aria-hidden="true"></span><b>Record</b></button>
      </div>
      <div class="take" id="take" hidden><label for="playback">Your recording</label><audio id="playback" controls preload="metadata"></audio></div>
    </section>
    <p class="headphones">Headphones help avoid feedback.</p>
  </div>
`;

const mic = document.querySelector<HTMLButtonElement>('#mic')!;
const micLabel = document.querySelector('#mic-label')!;
const status = document.querySelector('#status')!;
const note = document.querySelector<HTMLOutputElement>('#note')!;
const signal = document.querySelector('#signal')!;
const stage = document.querySelector<HTMLElement>('.stage')!;
const crowdMeter = document.querySelector<HTMLMeterElement>('.crowd-level meter')!;
let stageControls: ReturnType<typeof import('./trumpet-stage').mountTrumpetStage>;
const valveButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.valve'));
const heldValves = new Map<number | string, number>();
const valveIntervals = [2, 1, 3];
// B-flat trumpet, from written F-sharp 3 through C6. An empty string is open.
const fingerings = [
  '123', '13', '23', '12', '1', '2', '', '123', '13', '23', '12', '1',
  '2', '', '23', '12', '1', '2', '', '123', '1', '2', '', '1',
  '2', '', '23', '12', '1', '2', '',
];
let manualValves = new Set<number>();
let visualFingering = '';
let automaticFingering = '';
let valveSteps = 0;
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
let currentBuzz: Buzz = { level: 0, inputLevel: 0, pitch: 0 };
let lastPaint = 0;

function drawValves(pressed: string) {
  stageControls?.setValves(Array.from(pressed, key => Number(key) - 1));
}

function showNoteAndValves() {
  const pitch = trumpetPitch(currentBuzz.pitch, valveSteps);
  const midi = Math.round(69 + 12 * Math.log2(pitch / 440));
  const name = pitch ? `${notes[midi % 12]}${Math.floor(midi / 12) - 1}` : '—';
  if (note.value !== name) note.value = name;

  // A B-flat trumpet sounds two semitones below its written note.
  const nextAutomatic = pitch && !manualValves.size ? fingerings[midi + 2 - 54] ?? '' : '';
  if (automaticFingering !== nextAutomatic) {
    automaticFingering = nextAutomatic;
    valveButtons.forEach((button, index) => {
      button.classList.toggle('automatic', automaticFingering.includes(String(index + 1)));
    });
  }

  const nextVisual = manualValves.size
    ? valveButtons.map((_, index) => manualValves.has(index) ? index + 1 : '').join('')
    : automaticFingering;
  if (visualFingering === nextVisual) return;
  visualFingering = nextVisual;
  drawValves(visualFingering);
}

function applyValves() {
  manualValves = new Set(heldValves.values());
  valveSteps = valveIntervals.reduce((sum, semitones, index) => sum + (manualValves.has(index) ? semitones : 0), 0);
  valveButtons.forEach((button, index) => button.setAttribute('aria-pressed', String(manualValves.has(index))));
  session?.trumpet.play(currentBuzz, valveSteps);
  showNoteAndValves();
}

function pressValve(source: number | string, valve: number) {
  heldValves.set(source, valve);
  applyValves();
}

function releaseValve(source: number | string) {
  if (heldValves.delete(source)) applyValves();
}

void import('./trumpet-stage').then(({ mountTrumpetStage }) => {
  stageControls = mountTrumpetStage(stage, pressValve, releaseValve, energy => {
    const level = Math.round(energy * 100);
    if (crowdMeter.value !== level) crowdMeter.value = level;
  });
  drawValves(visualFingering);
}).catch(error => console.warn('3D trumpet unavailable', error));

valveButtons.forEach((button, index) => {
  button.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    button.setPointerCapture(event.pointerId);
    pressValve(event.pointerId, index);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    button.addEventListener(type, event => releaseValve(event.pointerId));
  }
  button.addEventListener('keydown', event => {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    if (!event.repeat) pressValve(`button-${index}`, index);
  });
  button.addEventListener('keyup', event => {
    if (event.key === ' ' || event.key === 'Enter') releaseValve(`button-${index}`);
  });
  button.addEventListener('blur', () => releaseValve(`button-${index}`));
  button.addEventListener('click', event => {
    if (event.detail !== 0) return;
    const source = `click-${index}`;
    pressValve(source, index);
    window.setTimeout(() => releaseValve(source), 160);
  });
});

window.addEventListener('keydown', event => {
  if (!['1', '2', '3'].includes(event.key) || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (!event.repeat) pressValve(event.code, Number(event.key) - 1);
});
window.addEventListener('keyup', event => releaseValve(event.code));
window.addEventListener('blur', () => {
  if (!heldValves.size) return;
  heldValves.clear();
  applyValves();
});

function showSignal({ level, inputLevel, pitch }: Buzz) {
  const active = Boolean(pitch);
  const nextStatus = active ? 'Trumpet playing' : 'Listening for a buzz';
  if (status.textContent !== nextStatus) status.textContent = nextStatus;
  signal.classList.toggle('playing', active);
  showNoteAndValves();

  const now = performance.now();
  if (now - lastPaint < 35) return;
  lastPaint = now;
  const strength = Math.min(1, Math.max(0, inputLevel - .0008) ** .55 * 4);
  stageControls?.setStrength(active ? .58 + Math.min(1, level * 8) * .42 : 0);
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
  currentBuzz = { level: 0, inputLevel: 0, pitch: 0 };
  signal.classList.remove('playing');
  bars.forEach(bar => bar.style.removeProperty('height'));
  stageControls?.setStrength(0);
  showNoteAndValves();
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
      audio: { channelCount: 1, autoGainControl: false, noiseSuppression: false, echoCancellation: false },
    });
    const input = await connectMicrophone(context, stream);
    const trumpet = createTrumpet(context);
    trumpet.setVolume(volume.valueAsNumber);
    session = { context, stream, trumpet, input };
    input.port.onmessage = ({ data }: MessageEvent<Buzz>) => {
      if (session?.input !== input) return;
      currentBuzz = data;
      trumpet.play(data, valveSteps);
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
