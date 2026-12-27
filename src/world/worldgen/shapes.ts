import type { BlockId, Facing } from '../map/blocks';
import { SAND_LAYER_IDS } from '../map/blocks';
import { hash2, valueNoise } from '../map/noise';
import type { Builder, Vec3 } from './parts';

export interface Batter {
  from: number;
  to: number;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  lean?: number;
  block: BlockId | ((y: number) => BlockId);
}

export function battered(at: Builder, { from, to, x0, x1, z0, z1, lean = 0, block }: Batter) {
  for (let y = from; y <= to; y++) {
    const inset = Math.floor((y - from) * lean);
    at.fill([x0 + inset, y, z0 + inset], [x1 - inset, y, z1 - inset], typeof block === 'function' ? block(y) : block);
  }
}

const STEP: Record<Facing, [number, number]> = { E: [1, 0], W: [-1, 0], S: [0, 1], N: [0, -1] };

export function stairs(at: Builder, [x, y, z]: Vec3, facing: Facing, width: number, rise: number, base: BlockId = 'sandstone', depth = rise) {
  const [dx, dz] = STEP[facing];
  for (let i = 0; i < rise; i++) {
    for (let w = 0; w < width; w++) {
      const px = x + dx * i + (dz ? w : 0);
      const pz = z + dz * i + (dx ? w : 0);
      at.set(px, y + i, pz, `stairSand${facing}`);
      for (let k = 1; k <= Math.min(i, depth); k++) at.set(px, y + i - k, pz, base);
    }
  }
}

export function disc(at: Builder, [cx, y, cz]: Vec3, radius: number, block: (r: number, angle: number) => BlockId | null | undefined) {
  const reach = Math.ceil(radius);
  for (let x = -reach; x <= reach; x++) {
    for (let z = -reach; z <= reach; z++) {
      const r = Math.hypot(x, z);
      if (r > radius) continue;
      const id = block(r, Math.atan2(z, x));
      if (id !== undefined) at.set(cx + x, y, cz + z, id);
    }
  }
}

export function palm(at: Builder, x: number, y: number, z: number, height: number) {
  at.fill([x, y, z], [x, y + height - 1, z], 'palmTrunk');
  at.set(x, y + height, z, 'palmCrown');
}

export function plantBed(at: Builder, [x0, y, z0]: Vec3, [x1, , z1]: Vec3, density = 0.5) {
  for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) {
    for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) {
      at.set(x, y - 1, z, hash2(x + 3, z) > 0.45 ? 'grassFull' : 'coarseDirt');
      if (at.get(x, y, z)) continue;
      const pick = hash2(x * 5 + 1, z * 3 + y);
      const thick = valueNoise(x + 60, z + 20, 4);
      if (pick < density * thick * 0.7) at.set(x, y, z, 'shrub');
      else if (pick > 0.985) at.set(x, y, z, 'agave');
      else if (pick > 0.62) at.plant('tufts', x, y, z);
      else if (pick > 0.57) at.plant('flowers', x, y, z);
    }
  }
}

export function sandDrift(at: Builder, x: number, y: number, z: number, depth: number) {
  if (at.get(x, y, z) || !at.get(x, y - 1, z) || depth < 1) return;
  at.set(x, y, z, depth >= 8 ? 'sand' : SAND_LAYER_IDS[Math.floor(depth) - 1]);
}
