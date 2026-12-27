import { WORLD } from '../map/world-data';
import { blockSand, BORDER_SECTORS } from './borderSand';
import { buffersOf, buildScenery, packGeometry, type PackedGeometry } from './scenery';
import type { ShadeMap } from './shade';

export type SceneryRequest = { type: 'scenery'; codes: Uint8Array<ArrayBuffer>; low: boolean } | { type: 'blocks'; sector: number };

export type SceneryMessage =
  | { type: 'scenery'; shade: ShadeMap; sand: PackedGeometry; rocks: PackedGeometry[]; smooth: PackedGeometry[] }
  | { type: 'blocks'; sector: number; blocks: PackedGeometry };

const send = (message: SceneryMessage, transfer: Transferable[]) => postMessage(message, { transfer });

onmessage = ({ data }: MessageEvent<SceneryRequest>) => {
  if (data.type === 'blocks') {
    const blocks = packGeometry(blockSand(BORDER_SECTORS[data.sector]));
    send({ type: 'blocks', sector: data.sector, blocks }, buffersOf(blocks));
    return;
  }
  WORLD.voxels = { codes: data.codes };
  const { shade, ...built } = buildScenery(data.low);
  WORLD.voxels = { codes: new Uint8Array(0) };
  const sand = packGeometry(built.sand);
  const rocks = built.rocks.map(packGeometry);
  const smooth = built.smooth.map(packGeometry);
  send({ type: 'scenery', shade, sand, rocks, smooth }, [shade.data.buffer, ...[sand, ...rocks, ...smooth].flatMap(buffersOf)]);
};
