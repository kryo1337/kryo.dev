import { type Ref, type RefObject, useEffect, useImperativeHandle, useRef } from 'react';
import { fetchPoints } from './sky/points';
import type { Show } from './sky/start';

export interface SkyHandle {
  aim: (project: number | null) => void;
  leave: () => number;
  enter: () => void;
}

export default function Sky({
  ref,
  playing,
  hologram,
  onHalt,
}: {
  ref: Ref<SkyHandle>;
  playing: boolean;
  hologram: RefObject<Element | null>;
  onHalt: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const show = useRef<Show>(null);
  const latest = useRef({ playing, aimed: null as number | null });

  useImperativeHandle(ref, () => ({
    aim(project) {
      latest.current.aimed = project;
      show.current?.aim(project);
    },
    leave: () => show.current?.leave() ?? 0,
    enter: () => show.current?.enter(),
  }));

  useEffect(() => {
    latest.current.playing = playing;
    show.current?.setPlaying(playing);
  }, [playing]);

  useEffect(() => {
    const ended = new AbortController();
    const begin = async () => {
      const points = fetchPoints(ended.signal);
      points.catch(() => {});
      const { startSky } = await import('./sky/start');
      if (ended.signal.aborted || !canvas.current) return;
      show.current = startSky({ canvas: canvas.current, hologram: () => hologram.current, playing: latest.current.playing, onHalt, points });
      if (show.current) show.current.aim(latest.current.aimed);
      else ended.abort();
    };
    if (document.readyState === 'complete') begin();
    else window.addEventListener('load', begin, { once: true });
    return () => {
      ended.abort();
      window.removeEventListener('load', begin);
      show.current?.stop();
      show.current = null;
    };
  }, [hologram, onHalt]);

  return <canvas ref={canvas} aria-hidden="true" className="fixed inset-x-0 top-0 -z-10 h-lvh w-full" />;
}
