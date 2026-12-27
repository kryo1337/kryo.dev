import { BLOCK_IDS, type BlockId, CODES, LIQUID_KIND, type ModelId, WIDE_MODEL_IDS } from '../map/blocks';
import { setVoxel, SIZE_Y, SIZE_Z, voxelAt, voxelIndex, type Voxels, X0, Y0, Z0 } from '../map/voxels';
import { modelAt } from '../render/models';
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
type Contacts = (index: number) => number[];

interface Surroundings {
  saved?: readonly Edit[];
  machineCells?: ReadonlySet<number>;
  builders?: Uint8Array;
}

const HEADER = `# Blocks changed by hand in build mode. Save in the game rewrites this file.
# part x y z before > after
# x y z count from the origin of the part, or from the middle of the map for "${WORLD_PART}".
# Git keeps the lines of both sides of a merge: run "bun run check:edits" after one and look for lines that came back.
`;
const LINE = /^(\S+) (-?\d+) (-?\d+) (-?\d+) (\w+) > (\w+)( floating)?$/;
const AIR = 'air';
const NAMED = 12;
const NO_CELLS: ReadonlySet<number> = new Set();

const WIDE_CODES = new Set<number>(WIDE_MODEL_IDS.map((id) => CODES[id]));

const NEIGHBOURS: Cell[] = [
  [0, -1, 0],
  [1, 0, 0],
  [-1, 0, 0],
  [0, 0, 1],
  [0, 0, -1],
  [0, 1, 0],
];

const OUTSIDE: Cell = [X0 - 1, Y0, Z0];

const isBlock = (code: number) => code > 0 && !LIQUID_KIND[code];
const nameOf = (id: string | null | undefined) => id ?? AIR;
const idOf = (name: string) => (name === AIR ? null : name);
const isKnown = (id: string | null): id is BlockId | null => id === null || Object.hasOwn(CODES, id);
const cellName = ({ part, x, y, z }: Edit) => `${part} ${x} ${y} ${z}`;
const lineOf = (edit: Edit) => `${cellName(edit)} ${nameOf(edit.was)} > ${nameOf(edit.now)}${edit.floating ? ' floating' : ''}`;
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
    .map((edit) => `${lineOf(edit)}\n`)
    .join('');

export function mergeEdits(current: string, base: string, next: string): string {
  const [merged, before, mine] = [current, base, next].map((text) => new Map(parseEdits(text).map((edit) => [cellName(edit), lineOf(edit)])));
  const clashes: string[] = [];
  for (const cell of new Set([...before.keys(), ...mine.keys()])) {
    const line = mine.get(cell);
    const found = merged.get(cell);
    if (line === before.get(cell) || line === found) continue;
    if (found !== before.get(cell)) clashes.push(cell);
    else if (line === undefined) merged.delete(cell);
    else merged.set(cell, line);
  }
  if (clashes.length) throw new Error(`edits.txt has other changes to the same cells: ${clashes.join(', ')}. Undo yours there to save the rest.`);
  return formatEdits(parseEdits([...merged.values()].join('\n')));
}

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

function cellAt(index: number): Cell {
  const y = index % SIZE_Y;
  const column = (index - y) / SIZE_Y;
  const z = column % SIZE_Z;
  return [(column - z) / SIZE_Z + X0, y + Y0, z + Z0];
}

function cellsOf({ codes }: Voxels, index: number): Cell[] {
  const cell = cellAt(index);
  if (!WIDE_CODES.has(codes[index])) return [cell];
  const [x, y, z] = cell;
  const pieces = modelAt(BLOCK_IDS[codes[index] - 1] as ModelId, x, y, z).filter(({ boxes }) => boxes.length);
  return [cell, ...pieces.map(({ offset: [dx, dy, dz] }): Cell => [x + dx, y + dy, z + dz])];
}

function widePieces(voxels: Voxels): Map<number, number[]> {
  const pieces = new Map<number, number[]>();
  voxels.codes.forEach((code, anchor) => {
    if (!code || !WIDE_CODES.has(code)) return;
    for (const cell of cellsOf(voxels, anchor)) {
      const index = voxelIndex(...cell);
      pieces.set(index, [...(pieces.get(index) ?? []), anchor]);
    }
  });
  return pieces;
}

function contactsIn(voxels: Voxels, machineCells: ReadonlySet<number>): Contacts {
  const holds = (index: number) => machineCells.has(index) || isBlock(voxels.codes[index]);
  let pieces: Map<number, number[]> | undefined;
  return (index) => {
    const wide = (pieces ??= widePieces(voxels));
    return cellsOf(voxels, index)
      .flatMap(([x, y, z]) => NEIGHBOURS.map(([dx, dy, dz]) => voxelIndex(x + dx, y + dy, z + dz)))
      .flatMap((next) => [next, ...(wide.get(next) ?? [])])
      .filter((other) => other >= 0 && other !== index && holds(other));
  };
}

function hangingGroups(added: ReadonlySet<number>, contacts: Contacts): number[][] {
  const seen = new Set<number>();
  const hanging: number[][] = [];
  for (const start of added) {
    if (seen.has(start)) continue;
    seen.add(start);
    const group = [start];
    let held = false;
    for (let i = 0; i < group.length; i++) {
      for (const other of contacts(group[i])) {
        if (!added.has(other)) held = true;
        else if (!seen.has(other)) {
          seen.add(other);
          group.push(other);
        }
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
  { saved = [], machineCells = NO_CELLS, builders }: Surroundings = {}
): Edit[] {
  const changed: number[] = [];
  for (let i = 0; i < before.codes.length; i++) if (before.codes[i] !== after.codes[i]) changed.push(i);
  const added = new Set(changed.filter((i) => isBlock(after.codes[i])));
  const contacts = contactsIn(after, machineCells);

  const builderOf = (index: number) => parts[(builders?.[index] ?? 0) - 1]?.name;
  const boxOf = (index: number) => partAt(parts, ...cellAt(index))?.name ?? WORLD_PART;
  const owners = new Map(saved.map((edit) => [voxelIndex(...(placed(parts, edit) ?? OUTSIDE)), edit.part]));
  for (const i of changed) {
    if (owners.has(i)) continue;
    const held = before.codes[i] ? [i] : contacts(i).filter((other) => !added.has(other));
    if (held.length) owners.set(i, held.map(builderOf).find(Boolean) ?? boxOf(i));
  }
  const spreading = [...added].filter((i) => owners.has(i));
  for (const i of spreading) {
    for (const other of contacts(i)) {
      if (!added.has(other) || owners.has(other)) continue;
      owners.set(other, owners.get(i)!);
      spreading.push(other);
    }
  }

  const floating = new Set(hangingGroups(added, contacts).flat());
  return changed
    .map((i) => {
      const part = owners.get(i) ?? boxOf(i);
      const [ox, oy, oz] = originOf(parts, part)!;
      const [x, y, z] = cellAt(i);
      return {
        part,
        x: x - ox,
        y: y - oy,
        z: z - oz,
        was: BLOCK_IDS[before.codes[i] - 1] ?? null,
        now: BLOCK_IDS[after.codes[i] - 1] ?? null,
        floating: floating.has(i),
      };
    })
    .sort(compareEdits);
}

export function checkEdits(
  generated: Voxels,
  edits: readonly Edit[],
  parts: readonly Part[],
  machineCells: ReadonlySet<number> = NO_CELLS
): string[] {
  const problems: string[] = [];
  const byCell = new Map<number, Edit>();
  const added = new Set<number>();
  for (const edit of edits) {
    const cell = placed(parts, edit);
    const at = cellName(edit);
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
    if (now && isBlock(CODES[now])) added.add(index);
  }
  const edited = { codes: generated.codes.slice() };
  applyEdits(edited, edits, parts);
  for (const group of hangingGroups(added, contactsIn(edited, machineCells))) {
    const blocks = group.map((index) => byCell.get(index)!);
    if (blocks.every((edit) => edit.floating)) continue;
    const names = blocks.slice(0, NAMED).map((edit) => `${cellName(edit)} ${nameOf(edit.now)}`);
    const more = blocks.length > NAMED ? ` and ${blocks.length - NAMED} more` : '';
    problems.push(`${blocks.length} added ${blocks.length === 1 ? 'block hangs' : 'blocks hang'} in the air: ${names.join(', ')}${more}`);
  }
  return problems;
}
