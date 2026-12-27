import type { BlockId } from '../map/blocks';
import { decorSupportY, type MachineSpot, type PlantKind, type WorldContent } from '../map/layout';
import { hash2 } from '../map/noise';
import { createVoxels, setVoxel, voxelAt, voxelIndex, type Voxels } from '../map/voxels';
import { machineBox, machineCells } from './machines';

export type Vec3 = readonly [number, number, number];

export interface Builder {
  set(x: number, y: number, z: number, id: BlockId | null): void;
  get(x: number, y: number, z: number): BlockId | undefined;
  fill(from: Vec3, to: Vec3, id: BlockId | null): void;
  machine(spot: MachineSpot): void;
  plant(kind: PlantKind, x: number, y: number, z: number): void;
}

export interface Part {
  name: string;
  origin: Vec3;
  min: Vec3;
  max: Vec3;
  build(at: Builder): void;
}

export interface Blueprint {
  ground(voxels: Voxels): void;
  parts: readonly Part[];
}

export type BuiltWorld = WorldContent & { builders: Uint8Array };

export const WORLD_PART = 'world';
const PART_NAME = /^[a-z][a-z0-9-]*$/;

const within = ({ min, max }: Pick<Part, 'min' | 'max'>, x: number, y: number, z: number) =>
  x >= min[0] && x <= max[0] && y >= min[1] && y <= max[1] && z >= min[2] && z <= max[2];

export function partAt(parts: readonly Part[], x: number, y: number, z: number): Part | undefined {
  return parts.findLast((part) => within(part, x - part.origin[0], y - part.origin[1], z - part.origin[2]));
}

function builderOf(part: Part, world: BuiltWorld, number: number): Builder {
  const { voxels, builders } = world;
  const [ox, oy, oz] = part.origin;
  const set: Builder['set'] = (x, y, z, id) => {
    if (!within(part, x, y, z)) throw new Error(`${part.name} builds outside its box at ${x} ${y} ${z}`);
    const index = voxelIndex(ox + x, oy + y, oz + z);
    if (index < 0) throw new Error(`${part.name} leaves the map at ${x} ${y} ${z}`);
    setVoxel(voxels, ox + x, oy + y, oz + z, id ?? undefined);
    builders[index] = number;
  };
  return {
    set,
    get: (x, y, z) => voxelAt(voxels, ox + x, oy + y, oz + z),
    fill([x0, y0, z0], [x1, y1, z1], id) {
      for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) {
        for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) {
          for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) set(x, y, z, id);
        }
      }
    },
    machine(spot) {
      const placed = { ...spot, x: spot.x + ox, y: spot.y + oy, z: spot.z + oz };
      const box = machineBox(placed);
      world.machines.push(placed);
      world.machineBoxes.push(box);
      for (const cell of machineCells(box)) {
        world.machineCells.add(cell);
        builders[cell] = number;
      }
    },
    plant(kind, x, y, z) {
      const spot = { x: ox + x, y: oy + y, z: oz + z, v: Math.floor(hash2(x * 7 + ox, z * 13 + oz) * 60) };
      world.decor[kind].push(spot);
      world.decorCells.add(voxelIndex(spot.x, spot.y - 1, spot.z));
      world.decorCells.add(voxelIndex(spot.x, spot.y, spot.z));
    },
  };
}

export function buildParts({ ground, parts }: Blueprint): BuiltWorld {
  const names = new Set<string>([WORLD_PART]);
  for (const { name } of parts) {
    if (names.has(name) || !PART_NAME.test(name)) throw new Error(`Bad or repeated part name: ${name}`);
    names.add(name);
  }
  const voxels = createVoxels();
  const world: BuiltWorld = {
    voxels,
    builders: new Uint8Array(voxels.codes.length),
    machines: [],
    machineCells: new Set(),
    machineBoxes: [],
    decor: { tufts: [], flowers: [] },
    decorCells: new Set(),
  };
  ground(world.voxels);
  parts.forEach((part, i) => part.build(builderOf(part, world, i + 1)));
  for (const spots of Object.values(world.decor)) {
    const open = spots.filter((spot) => {
      const y = decorSupportY(spot);
      return voxelAt(world.voxels, spot.x, y, spot.z) && !voxelAt(world.voxels, spot.x, y + 1, spot.z);
    });
    spots.splice(0, spots.length, ...open);
  }
  return world;
}
