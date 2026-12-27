import type { Vector3 } from 'three';
import { AXIS_MODELS, blockAt, type BlockId, FACING_MODELS, type Facing, GENERATED, isFlowing, isMachineCell, isSlab, isStair, placeBlock, removeBlock, voxelAt, voxelIndex } from '../map';
import type { Box } from '../physics/types';
import { blockBoxes, type Cell, isSolidPiece, wideCells, widePartsAt } from '../physics/world';
import type { RayTarget } from '../player/raycast';

type Hit = NonNullable<RayTarget>;

const isSandLayer = (id: BlockId | undefined) => id?.startsWith('sandLayer') ?? false;

const OPPOSITE: Record<Facing, Facing> = { N: 'S', S: 'N', E: 'W', W: 'E' };

function lookFacing({ x, z }: Vector3): Facing {
  if (Math.abs(x) > Math.abs(z)) return x > 0 ? 'E' : 'W';
  return z > 0 ? 'S' : 'N';
}

function hitFace({ cell, prev }: Hit): Facing | null {
  if (prev[0] !== cell[0]) return prev[0] > cell[0] ? 'E' : 'W';
  if (prev[2] !== cell[2]) return prev[2] > cell[2] ? 'S' : 'N';
  return null;
}

function orientBlock(id: BlockId, target: Hit, look: Vector3): BlockId | null {
  const topHalf = target.normalY === 0 ? target.yFrac > 0.5 : target.normalY === -1;
  const facing = lookFacing(look);
  const face = hitFace(target);
  if (isSlab(id)) return topHalf ? `${id}Top` : id;
  if (isStair(id)) return `${id}${facing}${topHalf ? 'I' : ''}`;
  if (id === 'ladder' || id === 'ivy' || id === 'banner') return face && `${id}${face}`;
  if (id === 'slope' || id === 'steep') return `${id}${topHalf ? 'Top' : ''}${facing}`;
  if ((AXIS_MODELS as readonly string[]).includes(id)) return `${id}${facing === 'E' || facing === 'W' ? (id === 'carpet' ? 'X' : 'Z') : id === 'carpet' ? 'Z' : 'X'}` as BlockId;
  if ((FACING_MODELS as readonly string[]).includes(id)) return `${id}${face ?? OPPOSITE[facing]}` as BlockId;
  if (id === 'trapdoor') return `trapdoor${face ?? OPPOSITE[facing]}${topHalf ? 'T' : ''}`;
  return id;
}

const touches = (a: Box, b: Box) =>
  a.minX < b.maxX && a.maxX > b.minX &&
  a.minY < b.maxY && a.maxY > b.minY &&
  a.minZ < b.maxZ && a.maxZ > b.minZ;

const isTaken = (cell: Cell) =>
  voxelIndex(...cell) < 0 || (blockAt(...cell) !== undefined && !isFlowing(...cell)) || widePartsAt(...cell).some(({ solid }) => solid);

function fits(id: BlockId, anchor: Cell, buried: boolean, player: Box): boolean {
  const solid = isSolidPiece(id);
  const span = wideCells(id, anchor).filter(({ boxes }) => boxes.length);
  const isAnchor = (cell: Cell) => cell.every((v, a) => v === anchor[a]);
  if (!buried && isTaken(anchor)) return false;
  if (span.some(({ cell }) => isMachineCell(...cell) || (solid && !isAnchor(cell) && isTaken(cell)))) return false;
  const boxes = solid ? span.flatMap((part) => part.boxes) : [];
  blockBoxes(id, ...anchor, boxes);
  return !boxes.some((box) => touches(box, player));
}

export function breakTarget({ hit }: Hit, player: Box): boolean {
  const sand = GENERATED.world ? voxelAt(GENERATED.world.voxels, ...hit) : undefined;
  const buried = sand !== undefined && isSandLayer(sand) && blockAt(...hit) !== sand && fits(sand, hit, true, player);
  return removeBlock(...hit) && (!buried || placeBlock(...hit, sand));
}

export function toggleTrapdoor({ hit }: Hit): boolean {
  const id = blockAt(...hit);
  if (!id) return false;
  const toggled = (id.endsWith('O') ? id.slice(0, -1) : `${id}O`) as BlockId;
  return removeBlock(...hit) && placeBlock(...hit, toggled);
}

export const isTrapdoor = ({ hit }: Hit) => blockAt(...hit)?.startsWith('trapdoor') ?? false;

const isCarpetEdge = ({ hit, cell }: Hit) => blockAt(...cell) === undefined && (blockAt(...hit)?.startsWith('carpet') ?? false);

export function placeAtTarget(selected: BlockId, aimed: Hit, look: Vector3, player: Box): boolean {
  const [x, y, z] = aimed.cell;
  const target: Hit = isCarpetEdge(aimed) ? { ...aimed, cell: [x, y - 1, z], prev: [x, y, z], normalY: 1 } : aimed;
  const id = orientBlock(selected, target, look);
  if (id === null) return false;
  const { hit, prev, normalY } = target;
  const buried = normalY === 1 && isSandLayer(blockAt(...hit)) && !isSandLayer(selected);
  const hanging = normalY === -1 && id.startsWith('steepTop');
  const cell: Cell = buried ? hit : hanging ? [prev[0], prev[1] - 1, prev[2]] : prev;
  if (!fits(id, cell, buried, player)) return false;
  if (buried) removeBlock(...cell);
  return placeBlock(...cell, id);
}
