import { BLOCK_IDS, BlockId, CODES, LIQUID_KIND, LIQUID_LEVEL, OPAQUE, SOLID } from './blocks';
import { FLUID_CAP, settleFluids } from './fluids';
import { DecorSpot, decorSupportY, PlantKind, WorldContent } from './layout';
import { createVoxels, setVoxel, SIZE_Y, SIZE_Z, voxelAt, voxelCode, voxelIndex, X0, Y0, Z0 } from './voxels';

const DEV = process.env.NODE_ENV === 'development';

const createWorld = (): WorldContent & { generated: boolean } => ({
  voxels: createVoxels(),
  machines: [],
  machineCells: new Set(),
  machineBoxes: [],
  decor: { tufts: [], flowers: [], mushrooms: [], rocks: [] },
  decorCells: new Set(),
  generated: false,
});

const globalStore = globalThis as unknown as {
  __kryoVoxelWorld?: ReturnType<typeof createWorld>;
  __kryoVoxelEdits?: WorldEdit[];
  __kryoVoxelHistory?: CellHistory[];
};

export const WORLD = DEV ? (globalStore.__kryoVoxelWorld ??= createWorld()) : createWorld();

export const SPAWN: [number, number, number] = [0.5, 1, -4.6];
export const SPAWN_YAW = Math.PI;

export function isSolid(x: number, y: number, z: number): boolean {
  return SOLID[voxelCode(WORLD.voxels, x, y, z)] === 1;
}

export function isMachineCell(x: number, y: number, z: number): boolean {
  return WORLD.machineCells.has(voxelIndex(x, y, z));
}

export function intersectsMachine(
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number
): boolean {
  for (const b of WORLD.machineBoxes) {
    if (
      minX < b.maxX && maxX > b.minX &&
      minY < b.maxY && maxY > b.minY &&
      minZ < b.maxZ && maxZ > b.minZ
    ) {
      return true;
    }
  }
  return false;
}

function decorVisible(spot: DecorSpot): boolean {
  const support = decorSupportY(spot);
  return blockAt(spot.x, support, spot.z) !== undefined && blockAt(spot.x, support + 1, spot.z) === undefined;
}

type DecorGroups = Record<PlantKind, DecorSpot[]>;

let decorCache: { version: number; spots: DecorGroups } | null = null;

export function visibleDecor(version: number): DecorGroups {
  if (!decorCache || decorCache.version !== version) {
    const spots = {} as DecorGroups;
    for (const [name, all] of Object.entries(WORLD.decor) as [keyof DecorGroups, DecorSpot[]][]) {
      spots[name] = all.filter(decorVisible);
    }
    decorCache = { version, spots };
  }
  return decorCache.spots;
}

export interface WorldEdit {
  op: 'place' | 'remove';
  x: number;
  y: number;
  z: number;
  id?: BlockId;
}

export const EDITS: WorldEdit[] = DEV ? (globalStore.__kryoVoxelEdits ??= []) : [];

interface CellHistory {
  x: number;
  y: number;
  z: number;
  prev: BlockId | undefined;
}

export interface MapVersions {
  edits: number;
  lanterns: number;
  decor: number;
}

const NEIGHBOUR_OFFSETS: [number, number, number][] = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

export type TrackedId = 'glowstone' | 'lamp' | 'lantern';

const TRACKED: TrackedId[] = ['glowstone', 'lamp', 'lantern'];
const tracked = new Map<number, Set<number>>(TRACKED.map((id) => [CODES[id], new Set()]));

export const trackedCells = (id: TrackedId): ReadonlySet<number> => tracked.get(CODES[id])!;

export function* indexWorld(): Generator<undefined, void> {
  const codes = WORLD.voxels.codes;
  for (const [code, cells] of tracked) {
    cells.clear();
    for (let i = codes.indexOf(code); i >= 0; i = codes.indexOf(code, i + 1)) cells.add(i);
    yield;
  }
}

if (WORLD.generated) for (const steps = indexWorld(); !steps.next().done; );

export function voxelCoords(i: number): [number, number, number] {
  const y = i % SIZE_Y;
  const column = (i - y) / SIZE_Y;
  const z = column % SIZE_Z;
  return [(column - z) / SIZE_Z + X0, y + Y0, z + Z0];
}

let editVersion = 0;
let lanternVersion = 0;
let decorVersion = 0;
const history: CellHistory[] = DEV ? (globalStore.__kryoVoxelHistory ??= []) : [];
const changes: number[] = [];

export function takeChanges(): number[] {
  return changes.splice(0);
}

export function mapVersions(): MapVersions {
  return { edits: editVersion, lanterns: lanternVersion, decor: decorVersion };
}

function applyCell(x: number, y: number, z: number, id: BlockId | undefined) {
  const prev = blockAt(x, y, z);
  if (prev === id) return;
  const i = voxelIndex(x, y, z);
  if (prev !== undefined) tracked.get(CODES[prev])?.delete(i);
  setVoxel(WORLD.voxels, x, y, z, id);
  if (id !== undefined) tracked.get(CODES[id])?.add(i);
  changes.push(i);
  editVersion++;
  if (prev === 'lantern' || id === 'lantern' || NEIGHBOUR_OFFSETS.some(([dx, dy, dz]) => blockAt(x + dx, y + dy, z + dz) === 'lantern')) {
    lanternVersion++;
  }
  if (WORLD.decorCells.has(i)) decorVersion++;
}

export function blockAt(x: number, y: number, z: number): BlockId | undefined {
  return voxelAt(WORLD.voxels, x, y, z);
}

export function isWater(x: number, y: number, z: number): boolean {
  return LIQUID_KIND[voxelCode(WORLD.voxels, x, y, z)] === LIQUID_KIND[CODES.water];
}

const positionCache = new Map<TrackedId, { version: number; positions: [number, number, number][] }>();

export function layerPositions(id: TrackedId, version: number): [number, number, number][] {
  const cached = positionCache.get(id);
  if (cached && cached.version === version) return cached.positions;
  const voxels = WORLD.voxels;
  const occludes = (x: number, y: number, z: number) => OPAQUE[voxelCode(voxels, x, y, z)] === 1;
  const positions: [number, number, number][] = [];
  for (const i of [...trackedCells(id)].sort((a, b) => a - b)) {
    const [x, y, z] = voxelCoords(i);
    if (
      occludes(x + 1, y, z) &&
      occludes(x - 1, y, z) &&
      occludes(x, y + 1, z) &&
      occludes(x, y - 1, z) &&
      occludes(x, y, z + 1) &&
      occludes(x, y, z - 1)
    ) {
      continue;
    }
    positions.push([x, y, z]);
  }
  positionCache.set(id, { version, positions });
  return positions;
}

export function blocksNear(id: BlockId, half: number): [number, number, number][] {
  const codes = WORLD.voxels.codes;
  const code = CODES[id];
  const kind = LIQUID_KIND[code];
  const out: [number, number, number][] = [];
  for (let x = -half; x <= half; x++) {
    for (let z = -half; z <= half; z++) {
      const base = voxelIndex(x, Y0, z);
      for (let y = 0; y < SIZE_Y; y++) {
        const c = codes[base + y];
        if (c === code || (kind && LIQUID_KIND[c] === kind)) out.push([x, y + Y0, z]);
      }
    }
  }
  return out;
}

export function isFlowing(x: number, y: number, z: number): boolean {
  return LIQUID_LEVEL[voxelCode(WORLD.voxels, x, y, z)] > 0;
}

function settle(index: number, code: number): boolean {
  const changes = settleFluids(WORLD.voxels, [{ index, code }], (i) => WORLD.machineCells.has(i));
  if (!changes) {
    if (DEV) console.warn(`liquid spread over ${FLUID_CAP} cells, edit refused`);
    return false;
  }
  for (const c of changes) {
    const [x, y, z] = voxelCoords(c.index);
    const prev = c.prev ? BLOCK_IDS[c.prev - 1] : undefined;
    const id = c.code ? BLOCK_IDS[c.code - 1] : undefined;
    history.push({ x, y, z, prev });
    applyCell(x, y, z, id);
    if (prev !== undefined) EDITS.push({ op: 'remove', x, y, z });
    if (id !== undefined) EDITS.push({ op: 'place', x, y, z, id });
  }
  return true;
}

export function placeBlock(x: number, y: number, z: number, id: BlockId): boolean {
  const i = voxelIndex(x, y, z);
  if (i < 0 || isMachineCell(x, y, z) || (blockAt(x, y, z) !== undefined && !isFlowing(x, y, z))) return false;
  return settle(i, CODES[id]);
}

export function removeBlock(x: number, y: number, z: number): boolean {
  if (isMachineCell(x, y, z) || blockAt(x, y, z) === undefined) return false;
  return settle(voxelIndex(x, y, z), 0);
}

export function resetWorld() {
  for (let i = history.length - 1; i >= 0; i--) {
    const h = history[i];
    applyCell(h.x, h.y, h.z, h.prev);
  }
  history.length = 0;
  EDITS.length = 0;
}

export const fillWorld = (content: WorldContent) => Object.assign(WORLD, content);

export function finishWorld() {
  decorCache = null;
  positionCache.clear();
  WORLD.generated = true;
}

export const WORLD_EDGE = 196;

export const PLAYER_STATE = { x: SPAWN[0], y: SPAWN[1], z: SPAWN[2], yaw: 0 };
