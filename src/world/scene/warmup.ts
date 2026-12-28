import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { RootState, useFrame, useThree } from '@react-three/fiber';
import { Camera, DirectionalLight, Material, Mesh, Object3D, Scene, ShaderMaterial, Texture, WebGLRenderer, WebGLRenderTarget } from 'three';
import { Composer, drawFrame } from './Effects';
import { createStandIns, StandIns } from './standIns';
import { isReading } from '../machines/reading';
import { advanceFrontier, DRAWN } from '../map/chunks';
import { race, rehearse } from './upscaling';

export const FRAMES_NEEDED = 3;

let frames = 0;
let lastTick = -1;
let linked = false;
const listeners = new Set<() => void>();

export function resetWarmup() {
  frames = 0;
  lastTick = -1;
  linked = false;
}

function reportFrame(tick: number) {
  if (frames >= FRAMES_NEEDED || tick === lastTick) return;
  lastTick = tick;
  frames++;
  listeners.forEach((listener) => listener());
}

function reportLinked() {
  linked = true;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useFramesRendered() {
  return useSyncExternalStore(subscribe, () => frames, () => 0);
}

export function useLinked() {
  return useSyncExternalStore(subscribe, () => linked, () => false);
}

const SLICE_MS = 8;
const PROGRAMS_PER_BATCH = 3;
const LINK_SHARE = 0.5;
const UPLOAD_SHARE = 0.2;
const READING_MS = 1000 / 30 - 1;
const PRODUCTION = process.env.NODE_ENV === 'production';

interface Program {
  isReady(): boolean;
  getUniforms(): unknown;
}

interface Inputs {
  composer: Composer | null;
  mounted: boolean;
}

type Step = 'slice' | 'wait' | 'draw';
type Steps = Generator<Step, void, void>;

const materialsOf = (object: Object3D): Material[] => [(object as Mesh).material ?? []].flat();

function programOf(gl: WebGLRenderer, material: Material): Program | undefined {
  return (gl.properties.get(material) as { currentProgram?: Program }).currentProgram;
}

function descendants(root: Object3D): Object3D[] {
  const out: Object3D[] = [];
  root.traverse((object) => out.push(object));
  return out;
}

const uncompiled = (gl: WebGLRenderer, object: Object3D) => materialsOf(object).some((material) => !programOf(gl, material));

function* compileObjects(gl: WebGLRenderer, root: Object3D, scene: Scene, camera: Camera, fog = scene.fog): Steps {
  const target = new WebGLRenderTarget(1, 1);
  for (const object of descendants(root)) {
    if (!uncompiled(gl, object)) continue;
    const sceneFog = scene.fog;
    scene.fog = fog;
    gl.setRenderTarget(target);
    gl.compile(object, camera, scene);
    gl.setRenderTarget(null);
    scene.fog = sceneFog;
    yield 'slice';
  }
  target.dispose();
}

function compilePasses(gl: WebGLRenderer, composer: Composer, scene: Scene, camera: Camera) {
  const { render, clear } = gl;
  gl.clear = () => {};
  gl.render = (pass, view) => {
    if (pass !== scene && descendants(pass).some((object) => uncompiled(gl, object))) gl.compile(pass, view);
  };
  try {
    drawFrame(gl, composer, camera, 0);
  } finally {
    Object.assign(gl, { render, clear });
  }
}

function materialTextures(materials: Iterable<Material>): Texture[] {
  const out = new Set<Texture>();
  for (const material of materials) {
    const uniforms = Object.values((material as ShaderMaterial).uniforms ?? {}).map((uniform) => uniform.value);
    for (const value of [...Object.values(material), ...uniforms]) {
      if (value instanceof Texture) out.add(value);
    }
  }
  return [...out];
}

function programBatches(gl: WebGLRenderer, materials: Iterable<Material>): Material[][] {
  const byProgram = new Map<Program, Material[]>();
  for (const material of materials) {
    const program = programOf(gl, material)!;
    byProgram.set(program, [...(byProgram.get(program) ?? []), material]);
  }
  const groups = [...byProgram.values()];
  const batches: Material[][] = [];
  for (let i = 0; i < groups.length; i += PROGRAMS_PER_BATCH) batches.push(groups.slice(i, i + PROGRAMS_PER_BATCH).flat());
  return batches;
}

function* warmUp({ gl, scene, camera }: RootState, standIns: StandIns, inputs: { current: Inputs }): Steps {
  gl.capabilities.getMaxAnisotropy();
  yield* compileObjects(gl, scene, scene, camera);
  yield* compileObjects(gl, standIns.drawn, scene, camera);
  yield* compileObjects(gl, standIns.shadows, scene, camera, null);
  while (!inputs.current.composer) yield 'wait';
  compilePasses(gl, inputs.current.composer, scene, camera);
  yield 'slice';
  rehearse(() => compilePasses(gl, inputs.current.composer!, scene, camera));
  yield 'slice';

  const programs = gl.info.programs as unknown as Program[];
  let readyBefore = -1;
  for (;;) {
    const ready = programs.filter((program) => program.isReady()).length;
    if (ready === programs.length) break;
    if (inputs.current.mounted) {
      if (readyBefore < 0) readyBefore = ready;
      advanceFrontier((LINK_SHARE * (ready - readyBefore)) / (programs.length - readyBefore), DRAWN);
    }
    yield 'wait';
  }
  reportLinked();
  for (const program of [...programs]) {
    program.getUniforms();
    yield 'slice';
  }
  while (!inputs.current.mounted) yield 'wait';

  yield* compileObjects(gl, scene, scene, camera);
  const materials = new Set(descendants(scene).flatMap(materialsOf));
  const textures = materialTextures(materials);
  const batches = programBatches(gl, materials);
  const shown = new Map([...materials].map((material) => [material, material.visible]));
  const start = readyBefore < 0 ? 0 : LINK_SHARE;
  const report = (share: number) => advanceFrontier(start + (1 - start) * share, DRAWN);

  let decoded = false;
  Promise.all(
    textures.map((texture) => (texture.image instanceof HTMLImageElement ? texture.image.decode().catch(() => {}) : null))
  ).then(() => {
    decoded = true;
  });
  while (!decoded) yield 'wait';
  for (const [i, texture] of textures.entries()) {
    gl.initTexture(texture);
    report((UPLOAD_SHARE * (i + 1)) / textures.length);
    yield 'slice';
  }

  const context = gl.getContext() as WebGL2RenderingContext;
  try {
    for (const [i, batch] of batches.entries()) {
      shown.forEach((visible, material) => (material.visible = visible && batch.includes(material)));
      requestShadows(scene);
      yield 'draw';
      const fence = context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE, 0);
      do yield 'wait';
      while (fence && context.getSyncParameter(fence, context.SYNC_STATUS) !== context.SIGNALED);
      context.deleteSync(fence);
      report(UPLOAD_SHARE + ((1 - UPLOAD_SHARE) * (i + 1)) / batches.length);
    }
  } finally {
    shown.forEach((visible, material) => (material.visible = visible));
  }
  requestShadows(scene);
  yield* race(gl, () => drawFrame(gl, inputs.current.composer!, camera, 0));
}

function requestShadows(scene: Scene) {
  scene.traverse((object) => {
    if (object instanceof DirectionalLight && object.castShadow) object.shadow.needsUpdate = true;
  });
}

function advanceWarmup(steps: Steps, draw: () => void): boolean {
  const start = performance.now();
  for (;;) {
    const { done, value } = steps.next();
    if (done) return true;
    if (value === 'draw') draw();
    else if (value === 'wait' || performance.now() - start > SLICE_MS) return false;
  }
}

function useContextLoss() {
  const canvas = useThree((state) => state.gl.domElement);
  const [lost, setLost] = useState(false);
  useEffect(() => {
    if (!PRODUCTION) return;
    const onLost = () => setLost(true);
    canvas.addEventListener('webglcontextlost', onLost);
    return () => canvas.removeEventListener('webglcontextlost', onLost);
  }, [canvas]);
  if (lost) throw new Error('The WebGL context was lost');
}

export function Warmup({ composer, mounted }: Inputs) {
  useContextLoss();
  const inputs = useRef<Inputs>({ composer, mounted });
  const steps = useRef<Steps | null>(null);
  const standIns = useRef<StandIns | null>(null);
  const warm = useRef(false);
  const drawn = useRef({ at: 0, width: 0, height: 0 });

  useLayoutEffect(() => {
    inputs.current = { composer, mounted };
  }, [composer, mounted]);

  useEffect(
    () => () => {
      steps.current?.return();
      steps.current = null;
      standIns.current?.dispose();
      standIns.current = null;
      warm.current = false;
    },
    []
  );

  useFrame((state, delta) => {
    const draw = () => drawFrame(state.gl, composer!, state.camera, delta);
    if (warm.current) {
      reportFrame(state.clock.elapsedTime);
      if (!composer) return;
      const { width, height } = state.gl.domElement;
      const now = performance.now();
      const last = drawn.current;
      if (isReading() && now - last.at < READING_MS && width === last.width && height === last.height) return;
      drawn.current = { at: now, width, height };
      draw();
      return;
    }
    standIns.current ??= createStandIns();
    steps.current ??= warmUp(state, standIns.current, inputs);
    warm.current = advanceWarmup(steps.current, draw);
    if (warm.current) draw();
  }, 1);

  return null;
}
