import { BANNER_IDS, BlockId, blockAt, FLOW_IDS, hash2, isSolid, IVY_IDS, LADDER_IDS, mapVersions, type ModelId, PANE_IDS, PLATE_IDS, trackedCells, voxelCoords, voxelIndex, WALL_POST_IDS, WIDE_MODEL_IDS, WORLD, WORLD_EDGE } from '../map';
import { fenceBoxes, FULL, paneBoxes, SHAPES } from '../render/mesher';
import { isModel, modelAt, modelBoxes } from '../render/models';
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
  for (const shape of shapes ?? FULL) out.push(placedAt(x, y, z, shape));
}

const placedAt = (x: number, y: number, z: number, [x0, y0, z0, x1, y1, z1]: Shape): Box => ({
  minX: x + x0,
  minY: y + y0,
  minZ: z + z0,
  maxX: x + x1,
  maxY: y + y1,
  maxZ: z + z1,
});

export type Cell = [number, number, number];

interface WidePart {
  anchor: number;
  solid: boolean;
  fillsCell: boolean;
  boxes: Box[];
}

const WIDE = new Set<BlockId>(WIDE_MODEL_IDS);
const LOOSE = /^(carpet|lampRing|palmCrown|agave)/;
const NO_PARTS: readonly WidePart[] = [];

export const isSolidPiece = (id: BlockId) => WIDE.has(id) && !LOOSE.test(id);

const spanOf = (id: BlockId, [x, y, z]: Cell) => (WIDE.has(id) ? modelAt(id as ModelId, x, y, z) : []);

export const wideCells = (id: BlockId, anchor: Cell) =>
  spanOf(id, anchor).map(({ offset, boxes }) => {
    const cell: Cell = [anchor[0] + offset[0], anchor[1] + offset[1], anchor[2] + offset[2]];
    return { cell, boxes: boxes.map((box) => placedAt(...cell, box)) };
  });

export function pieceBounds(anchor: Cell): { center: Cell; size: Cell } {
  const id = blockAt(...anchor);
  const min: Cell = [0, 0, 0];
  const max: Cell = [1, 1, 1];
  for (const { offset } of id ? spanOf(id, anchor) : []) {
    for (let a = 0; a < 3; a++) {
      min[a] = Math.min(min[a], offset[a]);
      max[a] = Math.max(max[a], offset[a] + 1);
    }
  }
  return { center: anchor.map((v, a) => v + (min[a] + max[a]) / 2) as Cell, size: max.map((v, a) => v - min[a]) as Cell };
}

const wide = { version: -1, ids: new Map<number, ModelId>(), parts: new Map<number, WidePart[]>() };

function wideParts(): Map<number, WidePart[]> {
  const { ids, parts } = wide;
  const version = WORLD.generated ? mapVersions().edits : -1;
  if (version === wide.version) return parts;
  wide.version = version;
  for (const [anchor, id] of ids) {
    if (trackedCells(id).has(anchor)) continue;
    ids.delete(anchor);
    for (const { cell } of wideCells(id, voxelCoords(anchor))) {
      const index = voxelIndex(...cell);
      const rest = parts.get(index)?.filter((part) => part.anchor !== anchor);
      if (rest?.length) parts.set(index, rest);
      else parts.delete(index);
    }
  }
  for (const id of WIDE_MODEL_IDS) {
    const solid = isSolidPiece(id);
    const fillsCell = id.startsWith('steep');
    for (const anchor of trackedCells(id)) {
      if (ids.has(anchor)) continue;
      ids.set(anchor, id);
      for (const { cell, boxes } of wideCells(id, voxelCoords(anchor))) {
        const index = voxelIndex(...cell);
        const part = { anchor, solid, fillsCell, boxes };
        const there = parts.get(index);
        if (there) there.push(part);
        else parts.set(index, [part]);
      }
    }
  }
  return parts;
}

export function widePartsAt(x: number, y: number, z: number): readonly WidePart[] {
  const index = voxelIndex(x, y, z);
  return (index >= 0 && wideParts().get(index)) || NO_PARTS;
}

export const PHYSICS_WORLD: PhysicsWorld = {
  collectBoxes(minX, minY, minZ, maxX, maxY, maxZ, out) {
    const spanning = wideParts();
    for (let x = Math.floor(minX); x <= Math.floor(maxX); x++) {
      for (let y = Math.floor(minY) - 1; y <= Math.floor(maxY); y++) {
        for (let z = Math.floor(minZ); z <= Math.floor(maxZ); z++) {
          for (const part of spanning.get(voxelIndex(x, y, z)) ?? NO_PARTS) if (part.solid) out.push(...part.boxes);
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
