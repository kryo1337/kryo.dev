import { decodeWorld } from '../worldgen/bake';
import { drain, FRONTIER } from '../map/chunks';
import { fillWorld, indexWorld } from '../map/world-data';
import type { MeshBuffers } from './mesher';
import { meshWorld, SectorBuffers } from './meshes';

export type MeshMessage =
  | { type: 'chunks'; chunks: number[] }
  | { type: 'sector'; sector: number; buffers: SectorBuffers }
  | { type: 'done' };

const PROGRESS_MS = 16;

const send = (message: MeshMessage, transfer: Transferable[] = []) => postMessage(message, { transfer });

const arraysOf = (mesh: MeshBuffers | null) =>
  mesh ? [mesh.shorts, mesh.indices, ...(mesh.bytes ? [mesh.bytes] : [])].map((array) => array.buffer) : [];

onmessage = ({ data }: MessageEvent<ArrayBuffer>) => {
  fillWorld(decodeWorld(new Uint8Array(data)));
  drain(indexWorld());
  let chunks: number[] = [];
  let sent = performance.now();
  const flush = () => {
    send({ type: 'chunks', chunks });
    chunks = [];
    sent = performance.now();
  };
  drain(
    meshWorld(
      FRONTIER,
      (chunk) => {
        chunks.push(chunk);
        if (performance.now() - sent > PROGRESS_MS) flush();
      },
      (sector, buffers) => send({ type: 'sector', sector, buffers }, [...arraysOf(buffers.blocks), ...arraysOf(buffers.water)])
    )
  );
  flush();
  send({ type: 'done' });
};
