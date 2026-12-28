/* eslint-disable */
// @ts-nocheck
import { readFileSync, writeFileSync } from 'node:fs';
import { brotliCompressSync } from 'node:zlib';
import sharp from 'sharp';
import { WORLD, X0, Y0, Z0, SIZE_X, SIZE_Y, SIZE_Z, BLOCK_IDS, BLOCK_DEFS, OPAQUE } from '../src/world/map/index.ts';
import { fillWorld } from '../src/world/map/world-data.ts';
import { decodeWorld } from '../src/world/worldgen/bake.ts';
import { drawBoxes } from '../src/world/render/mesher.ts';
import { isModel, modelAt } from '../src/world/render/models.ts';
import { DIRS } from '../src/world/render/grid.ts';
import { personalProjects } from '../src/projects.ts';

fillWorld(decodeWorld(new Uint8Array(readFileSync(new URL('../public/world/world.bin', import.meta.url)))));
const codes = WORLD.voxels.codes;
const lums: Record<string, number> = {};
for (const id of BLOCK_IDS) { try { const { channels: [r, g, b] } = await sharp(new URL('../public' + (BLOCK_DEFS as any)[id].top, import.meta.url).pathname).stats(); lums[id] = 0.3 * r.mean + 0.6 * g.mean + 0.1 * b.mean; } catch { lums[id] = 128; } }
const index = (x: number, y: number, z: number) => (x * SIZE_Z + z) * SIZE_Y + y;
const inside = (x: number, y: number, z: number) => x >= 0 && y >= 0 && z >= 0 && x < SIZE_X && y < SIZE_Y && z < SIZE_Z;
const open = new Uint8Array(codes.length);
const stack: number[] = [];
const visit = (x: number, y: number, z: number) => { if (!inside(x, y, z)) return; const i = index(x, y, z); if (!open[i] && !OPAQUE[codes[i]]) { open[i] = 1; stack.push(i); } };
for (let x = 0; x < SIZE_X; x++) for (let z = 0; z < SIZE_Z; z++) visit(x, SIZE_Y - 1, z);
while (stack.length) { const i = stack.pop()!; const y = i % SIZE_Y, c = (i - y) / SIZE_Y, z = c % SIZE_Z, x = (c - z) / SIZE_Z; for (const [a, b, d] of DIRS) visit(x + a, y + b, z + d); }
const seen = (x: number, y: number, z: number) => !inside(x, y, z) ? y >= SIZE_Y : open[index(x, y, z)] === 1;
type Quad = [number, number, number, number, number, number, number, number];
const quads: Quad[] = [];
const count = { cubes: 0, shapes: 0, models: 0 };
const face = (x: number, y: number, z: number, box: readonly number[], dir: number, lum: number, kind: number) => {
  const axis = dir >> 1, top = dir % 2 === 0;
  const lo = [box[0], box[1], box[2]], hi = [box[3], box[4], box[5]];
  const at = [...lo]; at[axis] = top ? hi[axis] : lo[axis];
  const [u, v] = axis === 0 ? [2, 1] : axis === 1 ? [0, 2] : [0, 1];
  const du = Math.round((hi[u] - lo[u]) * 16), dv = Math.round((hi[v] - lo[v]) * 16);
  if (du && dv) quads.push([Math.round((x + at[0]) * 16), Math.round((y + at[1]) * 16), Math.round((z + at[2]) * 16), dir, Math.min(255, Math.round(lum)), du, dv, kind]);
};
const LEVEL = [0, ...BLOCK_IDS.map((id, i) => OPAQUE[i + 1] ? 8 : +(/^sandLayer(\d)$/.exec(id)?.[1] ?? 0))];
const flat = (id?: string) => !!id && /^(sandLayer|slab(?!.*Top)|stair)/.test(id);
for (let x = 0; x < SIZE_X; x++) for (let z = 0; z < SIZE_Z; z++) for (let y = 0; y < SIZE_Y; y++) {
  const code = codes[index(x, y, z)]; if (!code) continue; const id = BLOCK_IDS[code - 1];
  if (OPAQUE[code]) { DIRS.forEach(([a, b, d], dir) => { if (!seen(x + a, y + b, z + d)) return; if (dir === 2 && y + 1 < SIZE_Y && flat(BLOCK_IDS[codes[index(x, y + 1, z)] - 1])) return; if (x + a < 0 || z + d < 0 || x + a >= SIZE_X || z + d >= SIZE_Z) return; count.cubes++; face(x, y, z, [0, 0, 0, 1, 1, 1], dir, lums[id], 0); }); continue; }
  if (!open[index(x, y, z)]) continue;
  if (/^water/.test(id)) { if (!/^water/.test(BLOCK_IDS[codes[index(x, y + 1, z)] - 1] ?? '')) face(x, y, z, [0, 0, 0, 1, 0.85, 1], 2, 120, 1); continue; }
  if (isModel(id)) { for (const cell of modelAt(id, x + X0, y + Y0, z + Z0, true)) for (const q of cell.quads) { count.models++; face(x + cell.offset[0], y + cell.offset[1], z + cell.offset[2], q.box, q.dir, (lums[q.material] ?? 128) * Math.min(1.2, q.shade || 1), 2); } continue; }
  for (const box of drawBoxes(id, x + X0, y + Y0, z + Z0)) DIRS.forEach(([a, b, d], dir) => { if (LEVEL[code] && dir >> 1 !== 1 && inside(x + a, y, z + d) && LEVEL[codes[index(x + a, y, z + d)]] >= LEVEL[code]) return; if (LEVEL[code] && dir === 3) return; const edge = dir % 2 === 0 ? box[3 + (dir >> 1)] === 1 : box[dir >> 1] === 0; if (edge && !seen(x + a, y + b, z + d)) return; count.shapes++; face(x, y, z, box, dir, lums[id], 0); });
}
const CHUNK = 16; const side = SIZE_X / CHUNK;
const chunkOf = (q: Quad) => Math.min(side - 1, Math.max(0, Math.floor(q[0] / 16 / CHUNK))) * side + Math.min(side - 1, Math.max(0, Math.floor(q[2] / 16 / CHUNK)));
const order = quads.map((q, i) => [chunkOf(q) * 6 + q[3], i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
const n = quads.length; const out = new DataView(new ArrayBuffer(n * 12)); const starts = new Array(side * side * 6 + 1).fill(0);
order.forEach(([c, i], k) => { const [x, y, z, dir, lum, du, dv, kind] = quads[i]; starts[c + 1] = k + 1; [Math.max(0, x), Math.max(0, y), Math.max(0, z)].forEach((v, j) => out.setUint16(k * 12 + j * 2, v, true)); [dir, lum, du, dv, kind, 0].forEach((v, j) => out.setUint8(k * 12 + 6 + j, v)); });
for (let c = 1; c <= side * side * 6; c++) starts[c] ||= starts[c - 1];
const bytes = new Uint8Array(out.buffer); writeFileSync(new URL('quads.bin', import.meta.url), bytes);
const planes = new Uint8Array(bytes.length); for (let i = 0; i < n; i++) for (let k = 0; k < 12; k++) planes[k * n + i] = bytes[i * 12 + k];
const tops = new Uint8Array(SIZE_X * SIZE_Z); for (let x = 0; x < SIZE_X; x++) for (let z = 0; z < SIZE_Z; z++) { let y = SIZE_Y - 1; while (y && !codes[index(x, y, z)]) y--; tops[x * SIZE_Z + z] = y; } writeFileSync(new URL('tops.bin', import.meta.url), tops);
writeFileSync(new URL('meta.json', import.meta.url), JSON.stringify({ starts, tall: Array.from({ length: side * side }, (_, c) => { let lo = 1e9, hi = 0; for (let k = starts[c * 6]; k < starts[c * 6 + 6]; k++) { const y = quads[order[k][1]][1] / 16; lo = Math.min(lo, y); hi = Math.max(hi, y); } return [Math.floor(lo) - 9, Math.ceil(hi) - 7]; }), projects: WORLD.machines.map((m) => ({ title: personalProjects[m.projectIndex]?.title, index: m.projectIndex, at: [m.x, m.y, m.z] })) }));
console.log(count, 'quads', n, 'raw', bytes.length, 'brotli', brotliCompressSync(planes).length); console.log(JSON.stringify(WORLD.machines.map((m) => [personalProjects[m.projectIndex]?.title, m.x, m.y, m.z])));
