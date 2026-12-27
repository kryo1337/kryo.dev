import { BANNER_IDS, BlockId, blockAt, FLOW_IDS, hash2, isSolid, IVY_IDS, LADDER_IDS, PANE_IDS, PLATE_IDS, WALL_POST_IDS, WORLD, WORLD_EDGE } from '../map';
import { fenceBoxes, FULL, paneBoxes, SHAPES } from '../render/mesher';
import { isModel, modelBoxes } from '../render/models';
import { SIZE_Y, Y0 } from '../map/voxels';
import type { BlockMaterial, Box, PhysicsWorld } from './types';

type Shape = readonly [number, number, number, number, number, number];

const raised = (shapes?: readonly Shape[]) => shapes?.map(([x0, y0, z0, x1, , z1]): Shape => [x0, y0, z0, x1, 1.5, z1]);

const COLLISION: Partial<Record<BlockId, readonly Shape[]>> = {
  ...SHAPES,
  ...Object.fromEntries(WALL_POST_IDS.map((id) => [id, raised(SHAPES[id])])),
  lantern: [[0.248, 0, 0.248, 0.752, 0.756, 0.752]],
  water: [],
  lava: [],
  ...Object.fromEntries([...FLOW_IDS, ...PLATE_IDS, ...IVY_IDS, ...BANNER_IDS].map((id) => [id, []])),
};

const PANES = new Set<BlockId>(PANE_IDS);

const DEFAULT_MATERIAL: BlockMaterial = { slipperiness: 0.6, water: false, ladder: false, slime: false };

const MATERIALS: Partial<Record<BlockId, BlockMaterial>> = {
  water: { ...DEFAULT_MATERIAL, water: true },
  lava: { ...DEFAULT_MATERIAL, water: true },
  ice: { ...DEFAULT_MATERIAL, slipperiness: 0.98 },
  slime: { ...DEFAULT_MATERIAL, slipperiness: 0.8, slime: true },
  ...Object.fromEntries(FLOW_IDS.map((id) => [id, { ...DEFAULT_MATERIAL, water: true }])),
  ...Object.fromEntries([...LADDER_IDS, ...IVY_IDS].map((id) => [id, { ...DEFAULT_MATERIAL, ladder: true }])),
};

const WEST = -WORLD_EDGE;
const EAST = WORLD_EDGE;
const FAR = 1024;
export const CEILING = Y0 + SIZE_Y + 16;

const WALLS: Box[] = [
  { minX: WEST - FAR, minY: -FAR, minZ: -FAR, maxX: WEST, maxY: FAR, maxZ: FAR },
  { minX: EAST, minY: -FAR, minZ: -FAR, maxX: EAST + FAR, maxY: FAR, maxZ: FAR },
  { minX: -FAR, minY: -FAR, minZ: WEST - FAR, maxX: FAR, maxY: FAR, maxZ: WEST },
  { minX: -FAR, minY: -FAR, minZ: EAST, maxX: FAR, maxY: FAR, maxZ: EAST + FAR },
  { minX: -FAR, minY: CEILING, minZ: -FAR, maxX: FAR, maxY: CEILING + FAR, maxZ: FAR },
];

export function blockBoxes(id: BlockId, x: number, y: number, z: number, out: Box[]): void {
  if (id === 'hedge') {
    out.push({ minX: x, minY: y, minZ: z, maxX: x + 1, maxY: y + 0.42 + hash2(x, z) * 0.3, maxZ: z + 1 });
    return;
  }
  const shapes = isModel(id) ? modelBoxes(id, x, y, z) : PANES.has(id) ? paneBoxes(x, y, z) : id === 'fenceWood' ? fenceBoxes(x, y, z) : COLLISION[id];
  for (const s of shapes ?? FULL) {
    out.push({ minX: x + s[0], minY: y + s[1], minZ: z + s[2], maxX: x + s[3], maxY: y + s[4], maxZ: z + s[5] });
  }
}

export const PHYSICS_WORLD: PhysicsWorld = {
  collectBoxes(minX, minY, minZ, maxX, maxY, maxZ, out) {
    for (let x = Math.floor(minX); x <= Math.floor(maxX); x++) {
      for (let y = Math.floor(minY) - 1; y <= Math.floor(maxY); y++) {
        for (let z = Math.floor(minZ); z <= Math.floor(maxZ); z++) {
          if (!isSolid(x, y, z)) continue;
          const id = blockAt(x, y, z);
          if (id) blockBoxes(id, x, y, z, out);
        }
      }
    }
    for (const b of WORLD.machineBoxes) {
      if (b.minX <= maxX && b.maxX >= minX && b.minY <= maxY && b.maxY >= minY && b.minZ <= maxZ && b.maxZ >= minZ) out.push(b);
    }
    out.push(...WALLS);
  },
  material(x, y, z) {
    const id = blockAt(x, y, z);
    return (id && MATERIALS[id]) || DEFAULT_MATERIAL;
  },
};
