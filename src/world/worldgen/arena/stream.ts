import { columnIndex, SIZE_Z, X0, Z0 } from '../../map/voxels';
import type { Canvas } from './canvas';
import { inLake, MAX, MIN, PLAZA, STREAM_GATE } from './shape';

interface ChannelCell {
  level: number;
  floor: number;
}

export type Channel = Map<number, ChannelCell>;

const STREAM_STEP = 3;
const STREAM: [number, number][] = [[18, -43], [STREAM_GATE.x, STREAM_GATE.z], [16, -32], [14, -27], [11, -23]];

const sides = (c: number) => [c + 1, c - 1, c + SIZE_Z, c - SIZE_Z];

const flowLevel = (q: number, u: number) =>
  Math.max(0, Math.min(q, STREAM_GATE.flow - Math.max(0, (u - STREAM_GATE.z + STREAM_GATE.x) / STREAM_STEP)));

function streamSamples(heights: Int8Array): [number, number, number][] {
  const samples: [number, number, number][] = [];
  let streamLevel = STREAM_GATE.level;
  for (let i = 0; i < STREAM.length - 1; i++) {
    const [ax, az] = STREAM[i];
    const [bx, bz] = STREAM[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    for (let t = 0; t < len; t += 0.5) {
      const px = ax + ((bx - ax) * t) / len;
      const pz = az + ((bz - az) * t) / len;
      let ground = Infinity;
      for (const o of [0, STREAM_GATE.width + 1, -STREAM_GATE.width - 1]) {
        const ox = Math.round(px + ((bz - az) * o) / len);
        const oz = Math.max(MIN, Math.round(pz - ((bx - ax) * o) / len));
        ground = Math.min(ground, heights[columnIndex(ox, oz)] - 1);
      }
      streamLevel = Math.max(0, Math.min(streamLevel, 3 * Math.floor(ground / 3)));
      samples.push([px, pz, streamLevel]);
    }
  }
  return samples;
}

function cutBed(heights: Int8Array): Channel {
  const samples = streamSamples(heights);
  const channel: Channel = new Map();
  for (let x = MIN; x <= MAX; x++) {
    for (let z = MIN; z <= -PLAZA - 2; z++) {
      let rd2 = Infinity;
      let q = 0;
      let u = 0;
      for (const [px, pz, level] of samples) {
        const d2 = (x - px) ** 2 + (z - pz) ** 2;
        if (d2 < rd2) {
          rd2 = d2;
          q = level;
          u = pz - px;
        }
      }
      const rd = Math.sqrt(rd2);
      const c = columnIndex(x, z);
      if (rd <= STREAM_GATE.width && !inLake(x, z)) {
        const f = Math.floor(flowLevel(q, z - x));
        channel.set(c, { level: f, floor: f - 1 });
      } else if (rd < 12) {
        const f = flowLevel(q, u);
        heights[c] = Math.min(heights[c], Math.floor((q > STREAM_GATE.flow ? Math.min(q, f + Math.max(0, rd - 4) * 0.6) : f) + 1 + Math.max(0, rd - STREAM_GATE.width - 0.5) * 1.1));
      }
    }
  }
  return channel;
}

function addSpills(channel: Channel) {
  const spill = new Map<number, number>();
  for (const [c, cell] of channel) {
    for (const n of sides(c)) {
      if (channel.has(n)) continue;
      const low = Math.min(...sides(n).map((m) => channel.get(m)?.level ?? Infinity));
      if (low < cell.level) spill.set(n, low);
    }
  }
  for (const [n, level] of spill) channel.set(n, { level, floor: level - 1 });
}

function raiseBanks(channel: Channel, heights: Int8Array) {
  for (const [c, cell] of channel) {
    for (const n of sides(c)) {
      const next = channel.get(n);
      if (next && next.level < cell.level) cell.floor = Math.min(cell.floor, next.level - 1);
      const x = Math.floor(n / SIZE_Z) + X0;
      const z = (n % SIZE_Z) + Z0;
      if (inLake(x, z) && cell.level > 0) cell.floor = Math.min(cell.floor, -1);
      if (!next && !inLake(x, z)) heights[n] = Math.max(heights[n], cell.level);
    }
  }
  for (const [c, cell] of channel) heights[c] = cell.floor;
}

export function carveStream({ heights }: Canvas): Channel {
  const channel = cutBed(heights);
  addSpills(channel);
  raiseBanks(channel, heights);
  return channel;
}
