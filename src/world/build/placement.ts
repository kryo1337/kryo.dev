import type { Vector3 } from 'three';
import { AXIS_MODELS, blockAt, type BlockId, FACING_MODELS, type Facing, isFlowing, isSlab, isStair, placeBlock, removeBlock } from '../map';
import type { Box } from '../physics/types';
import { blockBoxes } from '../physics/world';
import type { RayTarget } from '../player/raycast';

type Hit = NonNullable<RayTarget>;

const isSandLayer = (id: BlockId | undefined) => id?.startsWith('sandLayer') ?? false;

const OPPOSITE: Record<Facing, Facing> = { N: 'S', S: 'N', E: 'W', W: 'E' };

function lookFacing({ x, z }: Vector3): Facing {
  if (Math.abs(x) > Math.abs(z)) return x > 0 ? 'E' : 'W';
  return z > 0 ? 'S' : 'N';
}

function hitFace({ hit, prev }: Hit): Facing | null {
  if (prev[0] !== hit[0]) return prev[0] > hit[0] ? 'E' : 'W';
  if (prev[2] !== hit[2]) return prev[2] > hit[2] ? 'S' : 'N';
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

function overlaps(id: BlockId, [x, y, z]: Hit['prev'], player: Box): boolean {
  const boxes: Box[] = [];
  blockBoxes(id, x, y, z, boxes);
  return boxes.some(
    (b) =>
      b.minX < player.maxX && b.maxX > player.minX &&
      b.minY < player.maxY && b.maxY > player.minY &&
      b.minZ < player.maxZ && b.maxZ > player.minZ
  );
}

export const breakTarget = ({ hit }: Hit): boolean => removeBlock(...hit);

export function toggleTrapdoor({ hit }: Hit): boolean {
  const id = blockAt(...hit);
  if (!id) return false;
  const toggled = (id.endsWith('O') ? id.slice(0, -1) : `${id}O`) as BlockId;
  return removeBlock(...hit) && placeBlock(...hit, toggled);
}

export const isTrapdoor = ({ hit }: Hit) => blockAt(...hit)?.startsWith('trapdoor') ?? false;

export function placeAtTarget(selected: BlockId, target: Hit, look: Vector3, player: Box): boolean {
  const id = orientBlock(selected, target, look);
  const { hit, prev } = target;
  const buried = target.normalY === 1 && isSandLayer(blockAt(...hit)) && !isSandLayer(selected);
  const cell = buried ? hit : prev;
  if (id === null || overlaps(id, cell, player)) return false;
  if (buried) return removeBlock(...cell) && placeBlock(...cell, id);
  return (blockAt(...cell) === undefined || isFlowing(...cell)) && placeBlock(...cell, id);
}
