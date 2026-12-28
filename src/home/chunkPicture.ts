const COLUMNS = 16;
const ROWS = 9;
const PIXELS = 4;
const SPREAD = 0.56;
const UNEVEN = 0.2;
const LANDING = 0.07;
const ROUGH = 0.1;
const COOLING = 0.12;
const EMPTY = 'rgb(255 227 231 / 0.045)';
const DARK = '#090608';
const RED = '255 34 71';

type Source = HTMLImageElement | HTMLCanvasElement;

const TILES = Array.from({ length: COLUMNS * ROWS }, (_, i) => {
  const [column, row] = [i % COLUMNS, Math.floor(i / COLUMNS)];
  const away = Math.hypot((column + 0.5) / COLUMNS - 0.5, (row + 0.5) / ROWS - 0.5) * Math.SQRT2;
  const uneven = Math.abs(Math.sin(column * 12.9898 + row * 78.233) * 43758.5453) % 1;
  return { column, row, begins: away * SPREAD + uneven * UNEVEN };
});

const share = (v: number) => Math.min(1, Math.max(0, v));

function fitted(source: Source, width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext('2d')!;
  const [wide, tall] = source instanceof HTMLImageElement ? [source.naturalWidth, source.naturalHeight] : [source.width, source.height];
  const scale = Math.min(width / wide, height / tall);
  pen.fillStyle = DARK;
  pen.fillRect(0, 0, width, height);
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(source, (width - wide * scale) / 2, (height - tall * scale) / 2, wide * scale, tall * scale);
  return canvas;
}

export function createChunkPicture(canvas: HTMLCanvasElement, thumb: string, photo: HTMLImageElement) {
  const pen = canvas.getContext('2d')!;
  const ratio = Math.min(2, window.devicePixelRatio);
  const width = (canvas.width = Math.max(1, Math.round(canvas.clientWidth * ratio)));
  const height = (canvas.height = Math.max(1, Math.round(canvas.clientHeight * ratio)));
  let rough: Source | null = null;
  let sharp: Source | null = null;
  const small = new Image();
  small.src = thumb;
  small.decode().then(() => (rough = fitted(small, COLUMNS * PIXELS, ROWS * PIXELS)), () => {});
  photo.decode().then(() => (sharp = fitted(photo, width, height)), () => {});

  return (progress: number) => {
    pen.clearRect(0, 0, width, height);
    for (const { column, row, begins } of TILES) {
      const [x, y] = [Math.round((column * width) / COLUMNS), Math.round((row * height) / ROWS)];
      const [w, h] = [Math.round(((column + 1) * width) / COLUMNS) - x, Math.round(((row + 1) * height) / ROWS) - y];
      const since = progress - begins;
      const landed = share(since / LANDING);
      if (!landed) {
        pen.fillStyle = EMPTY;
        pen.fillRect(x, y, w - ratio, h - ratio);
        continue;
      }
      const drop = (1 - landed) ** 2 * h * 0.8;
      const detailed = sharp && since > ROUGH;
      const heat = detailed ? 0.5 * (1 - share((since - ROUGH) / COOLING)) : 1 - 0.55 * share(since / ROUGH);
      if (detailed) pen.drawImage(sharp!, x, y, w, h, x, y, w, h);
      else if (rough) {
        pen.imageSmoothingEnabled = false;
        pen.drawImage(rough, column * PIXELS, row * PIXELS, PIXELS, PIXELS, x, y + drop, w - ratio, h - ratio);
      }
      if (heat <= 0) continue;
      pen.fillStyle = `rgb(${RED} / ${heat * landed})`;
      pen.fillRect(x, y + drop, detailed ? w : w - ratio, detailed ? h : h - ratio);
    }
  };
}
