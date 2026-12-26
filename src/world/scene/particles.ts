import { BlockId, blockAt, blocksNear, CODES, FOUNTAIN_FALLS, hash2, LIQUID_KIND, SIZE_Y, SIZE_Z, voxelCoords, WORLD } from '../map';

const MOTES = 260;
const SPRAY = 260;
const SLAB = SIZE_Y * SIZE_Z;

export interface Particle {
  base: [number, number, number];
  kind: number;
}

export const PARTICLES: { glow: Particle[]; leaves: Particle[] } = { glow: [], leaves: [] };

export function* collectParticles(): Generator<void, void> {
  const glow: Particle[] = [];
  const leaves: Particle[] = [];
  for (let i = 0; i < MOTES; i++) {
    glow.push({ base: [hash2(i, 1) * 34, hash2(i, 2) * 12, hash2(i, 3) * 34], kind: 0 });
  }
  for (let i = 0; i < SPRAY; i++) {
    const [x, z] = FOUNTAIN_FALLS[i % FOUNTAIN_FALLS.length];
    glow.push({ base: [x + 0.5, 1.9, z + 0.5], kind: 2 });
  }
  const blocks = (id: BlockId) => blocksNear(id, 40);
  for (const [x, , z] of blocks('water')) {
    if (Math.abs(x) > 4 && hash2(x * 5, z * 7) < 0.35) glow.push({ base: [x + 0.5, 1.3, z + 0.5], kind: 1 });
  }
  yield;
  const canopy = [...blocks('leaves'), ...blocks('leavesOrange')].filter(
    ([x, y, z]) => y >= 4 && blockAt(x, y - 1, z) === undefined
  );
  for (const [x, y, z] of canopy) {
    const h = hash2(x * 13 + y, z * 17);
    if (h < 0.06) glow.push({ base: [x + 0.5, 1.4 + hash2(x, z) * 1.5, z + 0.5], kind: 1 });
    if (h > 0.9) leaves.push({ base: [x + 0.5, y, z + 0.5], kind: 3 });
  }
  yield;
  const codes = WORLD.voxels.codes;
  const lava = LIQUID_KIND[CODES.lava];
  for (let slab = 0; slab < codes.length; slab += SLAB) {
    yield;
    for (let i = slab; i < slab + SLAB; i++) {
      if (!codes[i]) continue;
      if (codes[i] === CODES.leavesPink && !codes[i - 1]) {
        const [x, y, z] = voxelCoords(i);
        if (hash2(x * 13 + y, z * 17) > 0.75) leaves.push({ base: [x + 0.5, y, z + 0.5], kind: 5 });
      }
      if (LIQUID_KIND[codes[i]] !== lava || codes[i + 1]) continue;
      const [x, y, z] = voxelCoords(i);
      if (hash2(x * 7 + y, z * 3) < 0.35) glow.push({ base: [x + 0.5, y + 0.8, z + 0.5], kind: 4 });
    }
  }
  Object.assign(PARTICLES, { glow, leaves });
}
