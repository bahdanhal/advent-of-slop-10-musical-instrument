import {
  ACESFilmicToneMapping, DirectionalLight, Group, MathUtils, PerspectiveCamera, PMREMGenerator,
  Scene, Vector3, WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createCrowd } from './crowd';
import { createTrumpetModel } from './trumpet-model';
import { createVenue, floorHeight, trumpetCenter } from './venue';

export function mountTrumpetStage(
  stage: HTMLElement,
  press: (source: number, valve: number) => void,
  release: (source: number) => void,
  setCrowdLevel: (energy: number) => void,
) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!context) return undefined;

  const renderer = new WebGLRenderer({ canvas, context });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  const scene = new Scene();
  function createReflections() {
    const room = new RoomEnvironment();
    const generator = new PMREMGenerator(renderer);
    const reflections = generator.fromScene(room, 0.045);
    room.dispose();
    generator.dispose();
    return reflections;
  }

  let reflections = createReflections();
  scene.environment = reflections.texture;
  scene.environmentIntensity = 1.05;

  const light = new DirectionalLight('#ffe3b5', 2.3);
  light.position.set(-3, 5, 5);
  scene.add(light);

  const venue = createVenue();
  const crowd = createCrowd(floorHeight);
  scene.add(venue, crowd.group);

  const camera = new PerspectiveCamera(31, 1, .1, 45);
  const pivot = new Group();
  const { model, pistons } = createTrumpetModel();
  model.rotation.y = -Math.PI + .43;
  model.rotation.z = -.02;
  model.scale.setScalar(.81);
  pivot.position.set(trumpetCenter, .02, -.1);
  pivot.add(model);
  scene.add(pivot);

  const pressed = new Set<number>();
  const hitPoint = new Vector3();
  let crowdEnergy = 0;
  let crowdBeat = 0;
  let strength = 0;
  let target = 0;
  let phase = 0;
  let frame: number | undefined;
  let previous = 0;
  let contextLost = false;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function render() {
    renderer.render(scene, camera);
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = stage;
    if (!width || !height || contextLost) return;
    camera.aspect = width / height;
    const distance = Math.max(8.6, 22.1 / camera.aspect);
    camera.position.set(0, distance * .22, distance);
    camera.lookAt(0, -.19, 0);
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    render();
  }

  function pose() {
    pivot.rotation.y = Math.sin(phase) * .35 * strength;
    pivot.rotation.z = Math.sin(phase + .58) * .13 * strength;
    pivot.rotation.x = Math.cos(phase * 2) * .07 * strength;
    pivot.position.x = trumpetCenter + Math.sin(phase) * .32 * strength;
    pivot.position.y = .02 + Math.abs(Math.sin(phase)) * .095 * strength;
  }

  function animate(now: number) {
    const dt = MathUtils.clamp((now - previous) / 1000, 0, .2);
    previous = now;
    const motionTarget = reducedMotion.matches ? 0 : target;
    strength = MathUtils.damp(strength, motionTarget, motionTarget > strength ? 10 : 6, dt);
    phase += dt * (5.2 + motionTarget * 2);

    // Heat builds with playing time and cools off quickly after the note ends.
    crowdEnergy = MathUtils.clamp(crowdEnergy + (target ? dt / 10 : -dt / 1.65), 0, 1);
    setCrowdLevel(crowdEnergy);
    crowdBeat = crowdEnergy ? crowdBeat + dt * (3.4 + crowdEnergy * 7.3) : 0;
    crowd.pose(crowdBeat, reducedMotion.matches ? 0 : crowdEnergy);
    let valvesMoving = false;
    pistons.forEach((piston, index) => {
      const travel = pressed.has(index) ? -.155 : 0;
      const next = MathUtils.damp(piston.position.y, .451 + travel, 32, dt);
      const moving = Math.abs(next - .451 - travel) > .001;
      piston.position.y = moving ? next : .451 + travel;
      valvesMoving ||= moving;
    });
    if (!target && !crowdEnergy && strength < .002 && !valvesMoving) {
      strength = 0;
      phase = 0;
      frame = undefined;
    } else {
      frame = requestAnimationFrame(animate);
    }
    pose();
    render();
  }

  function scheduleFrame() {
    if (frame !== undefined || contextLost) return;
    previous = performance.now();
    frame = requestAnimationFrame(animate);
  }

  function setStrength(value: number) {
    target = contextLost ? 0 : value;
    if (target) scheduleFrame();
  }

  function setValves(valves: readonly number[]) {
    pressed.clear();
    valves.forEach(valve => pressed.add(valve));
    if (reducedMotion.matches) {
      pistons.forEach((piston, index) => { piston.position.y = pressed.has(index) ? .296 : .451; });
      if (!contextLost) render();
    } else {
      scheduleFrame();
    }
  }

  function valveAt(event: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    let closest = -1;
    let distance = 21;
    pistons.forEach((piston, index) => {
      hitPoint.set(0, .30, 0);
      piston.localToWorld(hitPoint).project(camera);
      const x = rect.left + (hitPoint.x + 1) * rect.width / 2;
      const y = rect.top + (1 - hitPoint.y) * rect.height / 2;
      const gap = Math.hypot(event.clientX - x, event.clientY - y);
      if (gap < distance) {
        closest = index;
        distance = gap;
      }
    });
    return closest;
  }

  canvas.addEventListener('pointermove', event => {
    canvas.style.cursor = valveAt(event) === -1 ? '' : 'pointer';
  });
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    const valve = valveAt(event);
    if (valve === -1) return;
    canvas.setPointerCapture(event.pointerId);
    press(event.pointerId, valve);
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    canvas.addEventListener(event, pointer => release(pointer.pointerId));
  }

  function reset() {
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    strength = target = phase = crowdEnergy = crowdBeat = 0;
    setCrowdLevel(0);
    crowd.pose(0, 0);
    pose();
  }

  canvas.className = 'trumpet-canvas';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'A crowd on the left faces a brass trumpet on a raised stage to the right');
  stage.append(canvas);
  new ResizeObserver(resize).observe(stage);
  resize();
  stage.classList.add('has-model');

  canvas.addEventListener('webglcontextlost', () => {
    contextLost = true;
    reset();
    stage.classList.remove('has-model');
  });
  canvas.addEventListener('webglcontextrestored', () => {
    reflections.dispose();
    reflections = createReflections();
    scene.environment = reflections.texture;
    contextLost = false;
    resize();
    stage.classList.add('has-model');
    setValves([...pressed]);
  });
  reducedMotion.addEventListener('change', () => {
    reset();
    setValves([...pressed]);
  });

  return { setStrength, setValves };
}
