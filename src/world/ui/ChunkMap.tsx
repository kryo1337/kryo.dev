import { useEffect, useRef } from 'react';
import { hash2 } from '../map';
import { chunkState, CHUNKS, DONE, EMPTY, FRONTIER, GENERATED, heights, MAP_SIZE, pixels, PIXELS, subscribeChunks } from '../map/chunks';

const STATE_COLORS = [
  [32, 31, 40],
  [58, 61, 78],
];
const BRIGHTNESS = [0, 0, 0.42, 0.62, 0.8, 1];
const FRONT = [255, 31, 68, 150];

function shade(i: number, px: number, pz: number): number {
  const north = pz > 0 && pixels[(i - MAP_SIZE) * 4 + 3] ? heights[i - MAP_SIZE] : heights[i];
  const west = px > 0 && pixels[(i - 1) * 4 + 3] ? heights[i - 1] : heights[i];
  const relief = Math.max(-0.22, Math.min(0.12, (heights[i] - (north + west) / 2) * 0.06));
  return 1 + relief + (hash2(px * 7, pz * 13) - 0.5) * 0.06;
}

function ahead(chunk: number, state: number): boolean {
  const cx = Math.floor(chunk / CHUNKS);
  const cz = chunk % CHUNKS;
  return (
    (cx > 0 && chunkState(chunk - CHUNKS) < state) ||
    (cx < CHUNKS - 1 && chunkState(chunk + CHUNKS) < state) ||
    (cz > 0 && chunkState(chunk - 1) < state) ||
    (cz < CHUNKS - 1 && chunkState(chunk + 1) < state)
  );
}

function drawChunk(image: ImageData, front: ImageData, chunk: number, state: number, edge: boolean) {
  const px0 = Math.floor(chunk / CHUNKS) * PIXELS;
  const pz0 = (chunk % CHUNKS) * PIXELS;
  const size = state === DONE ? PIXELS : PIXELS - 1;
  for (let px = px0; px < px0 + PIXELS; px++) {
    for (let pz = pz0; pz < pz0 + PIXELS; pz++) {
      const i = pz * MAP_SIZE + px;
      const inside = px < px0 + size && pz < pz0 + size;
      image.data.fill(0, i * 4, i * 4 + 4);
      front.data.fill(0, i * 4, i * 4 + 4);
      if (!inside) continue;
      if (state >= GENERATED && pixels[i * 4 + 3]) {
        const k = shade(i, px, pz) * BRIGHTNESS[state];
        for (let c = 0; c < 3; c++) image.data[i * 4 + c] = pixels[i * 4 + c] * k;
      } else {
        image.data.set(STATE_COLORS[Math.min(state, 1)], i * 4);
      }
      image.data[i * 4 + 3] = 255;
      if (edge) front.data.set(FRONT, i * 4);
    }
  }
}

export default function ChunkMap() {
  const mapRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const map = mapRef.current!.getContext('2d')!;
    const overlay = overlayRef.current!;
    const front = overlay.getContext('2d')!;
    const image = map.createImageData(MAP_SIZE, MAP_SIZE);
    const busy = front.createImageData(MAP_SIZE, MAP_SIZE);
    const drawn = new Int8Array(CHUNKS * CHUNKS).fill(-1);
    const edges = new Uint8Array(CHUNKS * CHUNKS);
    const pulse = overlay.animate([{ opacity: 0.25 }, { opacity: 1 }], {
      duration: 520,
      iterations: Infinity,
      direction: 'alternate',
      easing: 'ease-in-out',
    });
    let frame = 0;
    const render = () => {
      frame = 0;
      for (const chunk of FRONTIER) {
        const state = chunkState(chunk);
        const edge = state > EMPTY && ahead(chunk, state) ? 1 : 0;
        if (drawn[chunk] === state && edges[chunk] === edge) continue;
        drawn[chunk] = state;
        edges[chunk] = edge;
        drawChunk(image, busy, chunk, state, edge === 1);
      }
      map.putImageData(image, 0, 0);
      front.putImageData(busy, 0, 0);
    };
    render();
    const unsubscribe = subscribeChunks(() => {
      frame ||= requestAnimationFrame(render);
    });
    return () => {
      unsubscribe();
      cancelAnimationFrame(frame);
      pulse.cancel();
    };
  }, []);

  return (
    <div className="relative size-full">
      <canvas ref={mapRef} width={MAP_SIZE} height={MAP_SIZE} className="absolute inset-0 size-full [image-rendering:pixelated]" />
      <canvas ref={overlayRef} width={MAP_SIZE} height={MAP_SIZE} className="absolute inset-0 size-full [image-rendering:pixelated]" />
    </div>
  );
}
