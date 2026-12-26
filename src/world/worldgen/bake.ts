import { BLOCK_IDS } from '../map/blocks';
import { createVoxels, SIZE_X, SIZE_Y, SIZE_Z, voxelIndex, X0, Y0, Z0 } from '../map/voxels';
import type { DecorSpot, MachineBox, MachineSpot, PlantKind, WorldContent } from '../map/layout';

export const WORLD_URL = '/world/world.bin';

interface BakeMeta {
  machines: MachineSpot[];
  machineBoxes: MachineBox[];
  machineCells: number[];
  decor: [PlantKind, number][];
  heights: number[];
}

const MAGIC = 0x444c574b;
const VERSION = 1;
const HEADER_FIELDS = 6;
const HEADER_BYTES = HEADER_FIELDS * 4;
const SPOT_BYTES = 6;
const NO_HEIGHT = 0;
const EXACT_HEIGHT = 255;

function fingerprint(): number {
  let h = 0x811c9dc5;
  for (const char of [X0, Y0, Z0, SIZE_X, SIZE_Y, SIZE_Z, ...BLOCK_IDS].join()) h = Math.imul(h ^ char.charCodeAt(0), 0x01000193);
  return h >>> 0;
}

function encodeRuns(codes: Uint8Array): Uint8Array {
  const runs: number[] = [];
  for (let base = 0; base < codes.length; base += SIZE_Y) {
    const end = base + SIZE_Y;
    for (let i = base; i < end; ) {
      const code = codes[i];
      const start = i;
      while (i < end && codes[i] === code) i++;
      runs.push(code, i === end ? 0 : i - start);
    }
  }
  return Uint8Array.from(runs);
}

function decodeRuns(runs: Uint8Array, codes: Uint8Array) {
  let i = 0;
  for (let r = 0; r < runs.length; r += 2) {
    const code = runs[r];
    const end = i + (runs[r + 1] || SIZE_Y - (i % SIZE_Y));
    if (code) for (let k = i; k < end; k++) codes[k] = code;
    i = end;
  }
  if (i !== codes.length) throw new Error(`world bake: voxel runs cover ${i} cells, expected ${codes.length}`);
}

export function encodeWorld(world: WorldContent): Uint8Array<ArrayBuffer> {
  const runs = encodeRuns(world.voxels.codes);
  const decor = Object.entries(world.decor) as [PlantKind, DecorSpot[]][];
  const spots = decor.flatMap(([, list]) => list);
  const heights: number[] = [];
  const spotBytes = new Uint8Array(spots.length * SPOT_BYTES);
  spots.forEach(({ x, z, v, y }, i) => {
    let height = NO_HEIGHT;
    if (y !== undefined) {
      height = Number.isInteger(y) ? y - Y0 + 1 : EXACT_HEIGHT;
      if (height === EXACT_HEIGHT) heights.push(y);
    }
    const cx = x - X0;
    const cz = z - Z0;
    [cx & 255, cx >> 8, cz & 255, cz >> 8, v, height].forEach((byte, field) => {
      spotBytes[field * spots.length + i] = byte;
    });
  });
  const meta: BakeMeta = {
    machines: world.machines,
    machineBoxes: world.machineBoxes,
    machineCells: [...world.machineCells],
    decor: decor.map(([kind, list]) => [kind, list.length]),
    heights,
  };
  const metaBytes = new TextEncoder().encode(JSON.stringify(meta));

  const bytes = new Uint8Array(HEADER_BYTES + runs.length + spotBytes.length + metaBytes.length);
  const header = new DataView(bytes.buffer);
  [MAGIC, VERSION, fingerprint(), runs.length, spots.length, metaBytes.length].forEach((value, i) => header.setUint32(i * 4, value, true));
  bytes.set(runs, HEADER_BYTES);
  bytes.set(spotBytes, HEADER_BYTES + runs.length);
  bytes.set(metaBytes, HEADER_BYTES + runs.length + spotBytes.length);
  return bytes;
}

export function decodeWorld(bytes: Uint8Array): WorldContent {
  if (bytes.length < HEADER_BYTES) throw new Error(`world bake: ${bytes.length} bytes is too short for a header`);
  const header = new DataView(bytes.buffer, bytes.byteOffset, HEADER_BYTES);
  const [magic, version, table, runLength, spotCount, metaLength] = Array.from({ length: HEADER_FIELDS }, (_, i) => header.getUint32(i * 4, true));
  if (magic !== MAGIC) throw new Error('world bake: not a baked world file');
  if (version !== VERSION) throw new Error(`world bake: format version ${version}, expected ${VERSION}`);
  if (table !== fingerprint()) throw new Error('world bake: made with a different block id table or grid size, bake the world again');
  const spotStart = HEADER_BYTES + runLength;
  const metaStart = spotStart + spotCount * SPOT_BYTES;
  if (bytes.length !== metaStart + metaLength) throw new Error(`world bake: ${bytes.length} bytes, expected ${metaStart + metaLength}`);

  const voxels = createVoxels();
  decodeRuns(bytes.subarray(HEADER_BYTES, spotStart), voxels.codes);

  const meta: BakeMeta = JSON.parse(new TextDecoder().decode(bytes.subarray(metaStart)));
  const field = (index: number) => bytes.subarray(spotStart + index * spotCount, spotStart + (index + 1) * spotCount);
  const [xLow, xHigh, zLow, zHigh, variants, heights] = Array.from({ length: SPOT_BYTES }, (_, i) => field(i));
  const decor = {} as WorldContent['decor'];
  const decorCells = new Set<number>();
  let i = 0;
  let exact = 0;
  for (const [kind, count] of meta.decor) {
    const list: DecorSpot[] = [];
    for (const end = i + count; i < end; i++) {
      const spot: DecorSpot = { x: xLow[i] + (xHigh[i] << 8) + X0, z: zLow[i] + (zHigh[i] << 8) + Z0, v: variants[i] };
      if (heights[i] !== NO_HEIGHT) spot.y = heights[i] === EXACT_HEIGHT ? meta.heights[exact++] : heights[i] - 1 + Y0;
      const support = Math.ceil(spot.y ?? 1) - 1;
      decorCells.add(voxelIndex(spot.x, support, spot.z));
      decorCells.add(voxelIndex(spot.x, support + 1, spot.z));
      list.push(spot);
    }
    decor[kind] = list;
  }
  return { voxels, machines: meta.machines, machineCells: new Set(meta.machineCells), machineBoxes: meta.machineBoxes, decor, decorCells };
}
