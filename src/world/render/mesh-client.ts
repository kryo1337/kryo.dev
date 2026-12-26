import type { MeshMessage } from './mesh.worker';
import { setSector } from './sectors';

export interface Mesher {
  run(bake: ArrayBuffer, onChunk: (chunk: number) => void): Promise<void>;
  stop(): void;
}

const SILENT_SECONDS = 10;

export function openMesher(): Mesher {
  let worker: Worker | undefined;
  const failed = new Promise<never>((_, reject) => {
    worker = new Worker(new URL('./mesh.worker.ts', import.meta.url), { type: 'module' });
    worker.onerror = (event) => {
      event.preventDefault();
      reject(new Error(event.message || 'the worker script did not load'));
    };
    worker.onmessageerror = () => reject(new Error('a worker message could not be read'));
  });
  failed.catch(() => {});
  const stop = () => worker?.terminate();
  return {
    run(bake, onChunk) {
      let silent = 0;
      let watch: ReturnType<typeof setInterval> | undefined;
      const done = new Promise<void>((resolve, reject) => {
        if (!worker) return;
        watch = setInterval(() => {
          silent = document.hidden ? 0 : silent + 1;
          if (silent >= SILENT_SECONDS) reject(new Error(`the worker was silent for ${SILENT_SECONDS} seconds`));
        }, 1000);
        worker.onmessage = ({ data }: MessageEvent<MeshMessage>) => {
          silent = 0;
          if (data.type === 'chunks') data.chunks.forEach(onChunk);
          else if (data.type === 'sector') setSector(data.sector, data.buffers);
          else resolve();
        };
        worker.postMessage(bake);
      });
      return Promise.race([done, failed]).finally(() => {
        clearInterval(watch);
        stop();
      });
    },
    stop,
  };
}
