import { type PLAYER_STATE, voxelIndex, type WorldEdit } from '../map';

export function editExport(edits: WorldEdit[], player: typeof PLAYER_STATE) {
  const first = new Map<number, WorldEdit['op']>();
  const last = new Map<number, WorldEdit>();
  for (const e of edits) {
    const k = voxelIndex(e.x, e.y, e.z);
    if (!first.has(k)) first.set(k, e.op);
    last.set(k, e);
  }
  const json = Array.from(last)
    .filter(([k, e]) => e.op === 'place' || first.get(k) === 'remove')
    .map(([, e]) => `    [${e.x}, ${e.y}, ${e.z}, ${e.op === 'place' ? `'${e.id}'` : 'null'}],`)
    .join('\n');
  const pos = `PLAYER ${JSON.stringify({
    x: +player.x.toFixed(2),
    y: +player.y.toFixed(2),
    z: +player.z.toFixed(2),
    yaw: +player.yaw.toFixed(2),
  })}`;
  return { json, pos };
}
