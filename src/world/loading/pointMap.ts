import type { Order } from './pointMap.worker';
import { createPoints, type Points } from './points';

interface PointMap extends Points {
  canvas: HTMLCanvasElement;
}

function drawsInWorkers() {
  if (typeof OffscreenCanvas === 'undefined' || !('transferControlToOffscreen' in HTMLCanvasElement.prototype)) return false;
  const gl = new OffscreenCanvas(1, 1).getContext('webgl2');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return gl !== null;
}

function inWorker(canvas: HTMLCanvasElement, still: boolean): Points {
  const worker = new Worker(new URL('./pointMap.worker.ts', import.meta.url), { type: 'module' });
  const send = (order: Order, moved: Transferable[] = []) => worker.postMessage(order, moved);
  const screen = canvas.transferControlToOffscreen();
  send({ canvas: screen, still }, [screen]);
  return {
    place: (place) => send({ place }),
    land: (land) => send({ land }),
    stop: () => worker.terminate(),
  };
}

function createPointMap(): PointMap | null {
  const canvas = document.createElement('canvas');
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const points = drawsInWorkers() ? inWorker(canvas, still) : createPoints(canvas, still);
  return points && { canvas, ...points };
}

let open: PointMap | null = null;

export const openPointMap = () => (open ??= createPointMap());

export function closePointMap() {
  open?.stop();
  open?.canvas.remove();
  open = null;
}
