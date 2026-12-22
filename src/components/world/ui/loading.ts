import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { DirectionalLight, Material, Texture, WebGLRenderTarget } from 'three';
import { advanceFrontier, DRAWN } from './chunks';

export const FRAMES_NEEDED = 3;

let frames = 0;
let lastTick = -1;
const listeners = new Set<() => void>();

export function resetFrames() {
  frames = 0;
  lastTick = -1;
}

export function reportFrame(tick: number) {
  if (frames >= FRAMES_NEEDED || tick === lastTick) return;
  lastTick = tick;
  frames++;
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

const SLICE_MS = 8;
const PROGRAMS_PER_BATCH = 3;

interface Program {
  isReady(): boolean;
  getUniforms(): unknown;
}

interface Warm {
  programs: Program[];
  used: Set<Program>;
  textures: Texture[];
  textureCount: number;
  decoded: boolean;
  batches: Material[][];
  shown: Map<Material, boolean>;
  next: number;
  fence: WebGLSync | null;
  done: boolean;
}

function materialTextures(materials: Iterable<Material>): Texture[] {
  const out = new Set<Texture>();
  for (const material of materials) {
    for (const value of Object.values(material)) {
      if (value instanceof Texture) out.add(value);
    }
  }
  return [...out];
}

export function Warmup({ composing }: { composing: boolean }) {
  const get = useThree((s) => s.get);
  const warm = useRef<Warm | null>(null);

  useLayoutEffect(() => {
    const { gl, scene, camera } = get();
    const target = new WebGLRenderTarget(1, 1);
    const previous = gl.getRenderTarget();
    gl.setRenderTarget(target);
    const materials = gl.compile(scene, camera);
    gl.setRenderTarget(previous);
    target.dispose();
    scene.visible = false;
    const byProgram = new Map<Program, Material[]>();
    for (const material of materials) {
      const program = (gl.properties.get(material) as { currentProgram: Program }).currentProgram;
      byProgram.set(program, [...(byProgram.get(program) ?? []), material]);
    }
    const programs = [...byProgram.keys()];
    const batches: Material[][] = [];
    for (let i = 0; i < programs.length; i += PROGRAMS_PER_BATCH) {
      batches.push(programs.slice(i, i + PROGRAMS_PER_BATCH).flatMap((program) => byProgram.get(program)!));
    }
    const textures = materialTextures(materials);
    const state: Warm = {
      programs,
      used: new Set(),
      textures,
      textureCount: textures.length,
      decoded: false,
      batches,
      shown: new Map([...materials].map((material) => [material, material.visible])),
      next: 0,
      fence: null,
      done: false,
    };
    warm.current = state;
    Promise.all(
      textures.map((texture) => (texture.image instanceof HTMLImageElement ? texture.image.decode().catch(() => {}) : null))
    ).then(() => {
      state.decoded = true;
    });
    return () => {
      state.shown.forEach((visible, material) => (material.visible = visible));
      scene.visible = true;
    };
  }, [get]);

  useFrame(({ clock, gl, scene }) => {
    const state = warm.current;
    if (!state) return;
    if (state.done) {
      reportFrame(clock.elapsedTime);
      return;
    }
    const start = performance.now();
    let ready = 0;
    for (const program of state.programs) {
      if (!program.isReady()) continue;
      ready++;
      if (state.used.has(program) || performance.now() - start > SLICE_MS) continue;
      program.getUniforms();
      state.used.add(program);
    }
    const linked = ready === state.programs.length && state.used.size === ready;
    if (linked && state.decoded) {
      while (state.textures.length && performance.now() - start < SLICE_MS) gl.initTexture(state.textures.pop()!);
    }
    const total = state.programs.length;
    const uploaded = 1 - state.textures.length / Math.max(1, state.textureCount);
    advanceFrontier(
      (0.3 * ready) / total + (0.1 * state.used.size) / total + 0.1 * uploaded + (0.5 * state.next) / state.batches.length,
      DRAWN
    );
    if (!linked || !state.decoded || !composing) return;
    const context = gl.getContext() as WebGL2RenderingContext;
    if (state.fence) {
      if (context.getSyncParameter(state.fence, context.SYNC_STATUS) !== context.SIGNALED) {
        state.shown.forEach((_, material) => (material.visible = false));
        return;
      }
      context.deleteSync(state.fence);
      state.fence = null;
    }
    if (state.textures.length) return;
    scene.traverse((object) => {
      if (object instanceof DirectionalLight && object.castShadow) object.shadow.needsUpdate = true;
    });
    scene.visible = true;
    const batch = state.batches[state.next];
    if (batch) {
      state.shown.forEach((visible, material) => (material.visible = visible && batch.includes(material)));
      state.next++;
      return;
    }
    state.shown.forEach((visible, material) => (material.visible = visible));
    state.done = true;
  });

  useFrame(({ gl }) => {
    const state = warm.current;
    if (!state || state.done || state.fence || !state.decoded) return;
    const context = gl.getContext() as WebGL2RenderingContext;
    state.fence = context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE, 0);
  }, 2);

  return null;
}
