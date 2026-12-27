import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { DirectionalLight } from 'three';
import { CODES, LIQUID_KIND, OPAQUE } from '../map/blocks';
import { SIZE_X, SIZE_Y, SIZE_Z, X0, Y0, Z0 } from '../map/voxels';
import { MapVersions, WORLD } from '../map/world-data';
import { LOW_END } from '../quality';
import { updateDetail } from '../render/sectors';
import { LIGHT_DISTANCE, lightBox, SHADOW_FAR, SHADOW_NEAR, SUN_COLOR, SUN_DIR, SUN_INTENSITY, WORLD_LIGHT_BOX } from './sky';

const POSITION = SUN_DIR.clone().multiplyScalar(LIGHT_DISTANCE);
const NEAR_HALF = 64;
const NEAR_STEP = 16;
const NEAR_SIZE = LOW_END ? 2048 : 4096;
const FAR_SIZE = LOW_END ? 2048 : 4096;
const HEIGHT_STEP = 16;

const GROUND = Uint8Array.from(OPAQUE);
for (const id of ['leaves', 'leavesPine', 'leavesDry', 'log'] as const) GROUND[CODES[id]] = 0;
for (let code = 0; code < GROUND.length; code++) if (LIQUID_KIND[code]) GROUND[code] = 1;

function heightRange(cx: number, cz: number): [number, number] {
  const codes = WORLD.voxels.codes;
  let lo = SIZE_Y;
  let hi = 0;
  for (let x = Math.max(0, cx - NEAR_HALF - X0); x <= Math.min(SIZE_X - 1, cx + NEAR_HALF - X0); x += 2) {
    for (let z = Math.max(0, cz - NEAR_HALF - Z0); z <= Math.min(SIZE_Z - 1, cz + NEAR_HALF - Z0); z += 2) {
      const base = (x * SIZE_Z + z) * SIZE_Y;
      let y = SIZE_Y - 1;
      while (y > 0 && !codes[base + y]) y--;
      hi = Math.max(hi, y);
      while (y > 0 && !GROUND[codes[base + y]]) y--;
      lo = Math.min(lo, y);
    }
  }
  return [Y0 + Math.max(0, lo - 2), Y0 + Math.min(SIZE_Y, hi + 2)];
}

function fitNear(light: DirectionalLight, cx: number, cz: number) {
  const [y0, y1] = heightRange(cx, cz);
  const { lo, hi } = lightBox(cx - NEAR_HALF, cx + NEAR_HALF, y0, y1, cz - NEAR_HALF, cz + NEAR_HALF);
  const camera = light.shadow.camera;
  const texelX = (hi[0] - lo[0] + 2) / NEAR_SIZE;
  const height = Math.ceil((hi[1] - lo[1] + 2) / HEIGHT_STEP) * HEIGHT_STEP;
  const texelY = height / NEAR_SIZE;
  camera.left = Math.floor(lo[0] / texelX) * texelX;
  camera.right = camera.left + texelX * NEAR_SIZE;
  camera.bottom = Math.floor(lo[1] / texelY) * texelY;
  camera.top = camera.bottom + height;
  camera.updateProjectionMatrix();
  light.shadow.needsUpdate = true;
}

export default function SunLight({ versions }: { versions: MapVersions }) {
  const near = useRef<DirectionalLight>(null);
  const far = useRef<DirectionalLight>(null);
  const cell = useRef({ x: NaN, z: NaN });

  useEffect(() => {
    cell.current.x = NaN;
    far.current!.shadow.needsUpdate = true;
  }, [versions]);

  useFrame(({ camera }) => {
    if (!WORLD.generated) return;
    const c = cell.current;
    const { x, z } = camera.position;
    if (updateDetail(x, z)) near.current!.shadow.needsUpdate = far.current!.shadow.needsUpdate = true;
    if (Math.abs(x - c.x) <= NEAR_STEP * 0.75 && Math.abs(z - c.z) <= NEAR_STEP * 0.75) return;
    c.x = Math.round(x / NEAR_STEP) * NEAR_STEP;
    c.z = Math.round(z / NEAR_STEP) * NEAR_STEP;
    fitNear(near.current!, c.x, c.z);
  });

  return (
    <>
      <directionalLight
        ref={near}
        position={POSITION}
        color={SUN_COLOR}
        intensity={SUN_INTENSITY}
        castShadow
        shadow-autoUpdate={false}
        shadow-mapSize={[NEAR_SIZE, NEAR_SIZE]}
        shadow-camera-near={SHADOW_NEAR}
        shadow-camera-far={SHADOW_FAR}
        shadow-bias={-0.00004}
        shadow-normalBias={0.1}
        shadow-radius={LOW_END ? 1 : 1.6}
      />
      <directionalLight
        ref={far}
        position={POSITION}
        intensity={0}
        castShadow
        shadow-autoUpdate={false}
        shadow-mapSize={[FAR_SIZE, FAR_SIZE]}
        shadow-camera-left={WORLD_LIGHT_BOX.lo[0]}
        shadow-camera-right={WORLD_LIGHT_BOX.hi[0]}
        shadow-camera-bottom={WORLD_LIGHT_BOX.lo[1]}
        shadow-camera-top={WORLD_LIGHT_BOX.hi[1]}
        shadow-camera-near={SHADOW_NEAR}
        shadow-camera-far={SHADOW_FAR}
        shadow-bias={-0.0001}
        shadow-normalBias={0.28}
        shadow-radius={1}
      />
    </>
  );
}
