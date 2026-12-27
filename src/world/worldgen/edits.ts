import { BLOCK_IDS, type BlockId, CODES, LIQUID_KIND } from '../map/blocks';
import { setVoxel, SIZE_Y, SIZE_Z, voxelAt, voxelCode, voxelIndex, type Voxels, X0, Y0, Z0 } from '../map/voxels';
import { type Part, partAt, WORLD_PART } from './parts';

export interface Edit {
  part: string;
  x: number;
  y: number;
  z: number;
  was: string | null;
  now: string | null;
  floating: boolean;
}

type Cell = [number, number, number];

const HEADER = `# Blocks changed by hand in build mode. Save in the game rewrites this file.
# part x y z before > after
# x y z count from the origin of the part, or from the middle of the map for "${WORLD_PART}".
# Git keeps the lines of both sides of a merge: run "bun run check:edits" after one and look for lines that came back.
`;
const LINE = /^(\S+) (-?\d+) (-?\d+) (-?\d+) (\w+) > (\w+)( floating)?$/;
const AIR = 'air';
const NAMED = 12;
const NO_CELLS: ReadonlySet<number> = new Set();

const NEIGHBOURS: Cell[] = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

const OUTSIDE: Cell = [X0 - 1, Y0, Z0];

const isBlock = (code: number) => code > 0 && !LIQUID_KIND[code];
const nameOf = (id: string | null | undefined) => id ?? AIR;
const idOf = (name: string) => (name === AIR ? null : name);
const isKnown = (id: string | null): id is BlockId | null => id === null || Object.hasOwn(CODES, id);
const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const compareEdits = (a: Edit, b: Edit) => compareText(a.part, b.part) || a.x - b.x || a.z - b.z || a.y - b.y;

export function parseEdits(text: string): Edit[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => {
      const match = LINE.exec(line);
      if (!match) throw new Error(`Not an edit: "${line}"`);
      const [, part, x, y, z, was, now, floating] = match;
      return { part, x: Number(x), y: Number(y), z: Number(z), was: idOf(was), now: idOf(now), floating: floating !== undefined };
    });
}

export const formatEdits = (edits: readonly Edit[]): string =>
  HEADER +
  [...edits]
    .sort(compareEdits)
    .map(({ part, x, y, z, was, now, floating }) => `${part} ${x} ${y} ${z} ${nameOf(was)} > ${nameOf(now)}${floating ? ' floating' : ''}\n`)
    .join('');

const originOf = (parts: readonly Part[], name: string) =>
  name === WORLD_PART ? ([0, 0, 0] as const) : parts.find((part) => part.name === name)?.origin;

function placed(parts: readonly Part[], { part, x, y, z }: Edit): Cell | null {
  const origin = originOf(parts, part);
  return origin ? [x + origin[0], y + origin[1], z + origin[2]] : null;
}

export function applyEdits(voxels: Voxels, edits: readonly Edit[], parts: readonly Part[]) {
  for (const edit of edits) {
    const cell = placed(parts, edit);
    if (cell && isKnown(edit.was) && isKnown(edit.now)) setVoxel(voxels, ...cell, edit.now ?? undefined);
  }
}

function hangingGroups(voxels: Voxels, added: ReadonlyMap<number, Cell>, machineCells: ReadonlySet<number>): Cell[][] {
  const holds = (cell: Cell, index: number) => machineCells.has(index) || isBlock(voxelCode(voxels, ...cell));
  const seen = new Set<number>();
  const hanging: Cell[][] = [];
  for (const [start, cell] of added) {
    if (seen.has(start)) continue;
    seen.add(start);
    const group = [cell];
    let held = false;
    for (let i = 0; i < group.length; i++) {
      const [x, y, z] = group[i];
      for (const [dx, dy, dz] of NEIGHBOURS) {
        const next: Cell = [x + dx, y + dy, z + dz];
        const index = voxelIndex(...next);
        if (added.has(index)) {
          if (!seen.has(index)) group.push(next);
          seen.add(index);
        } else if (holds(next, index)) held = true;
      }
    }
    if (!held) hanging.push(group);
  }
  return hanging;
}

export function diffEdits(
  before: Voxels,
  after: Voxels,
  parts: readonly Part[],
  { saved = [], machineCells = NO_CELLS }: { saved?: readonly Edit[]; machineCells?: ReadonlySet<number> } = {}
): Edit[] {
  const owners = new Map(saved.map((edit) => [voxelIndex(...(placed(parts, edit) ?? OUTSIDE)), edit.part]));
  const edits = new Map<number, Edit>();
  const added = new Map<number, Cell>();
  for (let i = 0; i < before.codes.length; i++) {
    if (before.codes[i] === after.codes[i]) continue;
    const y = i % SIZE_Y;
    const column = (i - y) / SIZE_Y;
    const z = column % SIZE_Z;
    const cell: Cell = [(column - z) / SIZE_Z + X0, y + Y0, z + Z0];
    const part = owners.get(i) ?? partAt(parts, ...cell)?.name ?? WORLD_PART;
    const [ox, oy, oz] = originOf(parts, part)!;
    edits.set(i, {
      part,
      x: cell[0] - ox,
      y: cell[1] - oy,
      z: cell[2] - oz,
      was: BLOCK_IDS[before.codes[i] - 1] ?? null,
      now: BLOCK_IDS[after.codes[i] - 1] ?? null,
      floating: false,
    });
    if (isBlock(after.codes[i])) added.set(i, cell);
  }
  for (const cell of hangingGroups(after, added, machineCells).flat()) edits.get(voxelIndex(...cell))!.floating = true;
  return [...edits.values()].sort(compareEdits);
}

export function checkEdits(
  generated: Voxels,
  edits: readonly Edit[],
  parts: readonly Part[],
  machineCells: ReadonlySet<number> = NO_CELLS
): string[] {
  const problems: string[] = [];
  const byCell = new Map<number, Edit>();
  const added = new Map<number, Cell>();
  for (const edit of edits) {
    const cell = placed(parts, edit);
    const at = `${edit.part} ${edit.x} ${edit.y} ${edit.z}`;
    if (!cell) {
      problems.push(`${at}: there is no part called ${edit.part}`);
      continue;
    }
    const where = `${at} (world ${cell.join(' ')})`;
    const index = voxelIndex(...cell);
    if (index < 0) {
      problems.push(`${where}: outside the map`);
      continue;
    }
    const { was, now } = edit;
    if (!isKnown(was) || !isKnown(now)) {
      const unknown = [...new Set([was, now])].filter((id) => !isKnown(id));
      problems.push(`${where}: there is no block called ${unknown.join(' or ')}`);
      continue;
    }
    if (byCell.has(index)) problems.push(`${where}: more than one entry for this cell`);
    const found = voxelAt(generated, ...cell);
    if (nameOf(found) !== nameOf(was)) problems.push(`${where}: expected ${nameOf(was)}, the generator now has ${nameOf(found)}`);
    if (was === now) problems.push(`${where}: the entry changes nothing`);
    if (now && machineCells.has(index)) problems.push(`${where}: ${now} is inside a project table`);
    byCell.set(index, edit);
    if (now && isBlock(CODES[now])) added.set(index, cell);
  }
  const edited = { codes: generated.codes.slice() };
  applyEdits(edited, edits, parts);
  for (const group of hangingGroups(edited, added, machineCells)) {
    const blocks = group.map((cell) => byCell.get(voxelIndex(...cell))!);
    if (blocks.every((edit) => edit.floating)) continue;
    const names = blocks.slice(0, NAMED).map(({ part, x, y, z, now }) => `${part} ${x} ${y} ${z} ${nameOf(now)}`);
    const more = blocks.length > NAMED ? ` and ${blocks.length - NAMED} more` : '';
    problems.push(`${blocks.length} added ${blocks.length === 1 ? 'block hangs' : 'blocks hang'} in the air: ${names.join(', ')}${more}`);
  }
  return problems;
}
