const FIRST = [4, 0, 8, 2, 6, 1, 7, 3, 5];
const GRID = 15;

export const MOST_DOTS = GRID * GRID;

export function spreadSlots(): Float32Array {
  const placed = FIRST.map((k) => [((k % 3) + 0.5) / 3, (Math.floor(k / 3) + 0.5) / 3]);
  const cells = Array.from({ length: MOST_DOTS }, (_, k) => ({
    u: ((k % GRID) + 0.5) / GRID,
    v: (Math.floor(k / GRID) + 0.5) / GRID,
    away: Infinity,
  }));
  const wrap = (d: number) => Math.min(Math.abs(d), 1 - Math.abs(d));
  const mark = ([u, v]: number[]) => {
    for (const cell of cells) cell.away = Math.min(cell.away, Math.hypot(wrap(cell.u - u), wrap(cell.v - v)));
  };
  placed.forEach(mark);
  while (placed.length < MOST_DOTS) {
    const { u, v } = cells.reduce((best, cell) => (cell.away > best.away + 1e-6 ? cell : best));
    placed.push([u, v]);
    mark([u, v]);
  }
  return new Float32Array(placed.flat());
}
