import { hash2 } from '../map';

const MOTES = 420;

export const MOTE_BOX: [number, number, number] = [34, 12, 34];

export const moteBases = (): Float32Array =>
  Float32Array.from({ length: MOTES * 3 }, (_, i) => hash2(Math.floor(i / 3), (i % 3) + 1) * MOTE_BOX[i % 3]);
