import { type Ref, type RefObject, useEffect, useImperativeHandle, useRef } from 'react';
import { fetchPoints } from './sky/points';
import type { Show } from './sky/start';

export interface SkyHandle {
  aim: (project: number | null) => void;
  arrival: (project: number) => number | null;
  leave: () => number;
  enter: () => void;
}

export default function Sky({
  ref,
  playing,
  bare,
  dimmed,
  hologram,
  onHalt,
  onLoaded,
}: {
  ref: Ref<SkyHandle>;
  playing: boolean;
  bare: boolean;
  dimmed: boolean;
  hologram: RefObject<Element | null>;
  onHalt: () => void;
  onLoaded: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const show = useRef<Show>(null);
  const latest = useRef({ playing, bare, dimmed, aimed: null as number | null });

  useImperativeHandle(ref, () => ({
    aim(project) {
      latest.current.aimed = project;
      show.current?.aim(project);
    },
    arrival: (project) => show.current?.arrival(project) ?? null,
    leave: () => show.current?.leave() ?? 0,
    enter: () => show.current?.enter(),
  }));

  useEffect(() => {
    latest.current.playing = playing;
    show.current?.setPlaying(playing);
  }, [playing]);

  useEffect(() => {
    Object.assign(latest.current, { bare, dimmed });
    show.current?.setView({ bare, dimmed });
  }, [bare, dimmed]);

  useEffect(() => {
    const ended = new AbortController();
    const begin = async () => {
      const points = fetchPoints(ended.signal);
      points.then(() => ended.signal.aborted || onLoaded()).catch(() => {});
      const { startSky } = await import('./sky/start');
      if (ended.signal.aborted || !canvas.current) return;
      show.current = startSky({ canvas: canvas.current, hologram: () => hologram.current, playing: latest.current.playing, onHalt, points });
      if (!show.current) return ended.abort();
      const { aimed, bare, dimmed } = latest.current;
      show.current.setView({ bare, dimmed });
      show.current.aim(aimed);
    };
    if (document.readyState === 'complete') begin();
    else window.addEventListener('load', begin, { once: true });
    return () => {
      ended.abort();
      window.removeEventListener('load', begin);
      show.current?.stop();
      show.current = null;
    };
  }, [hologram, onHalt, onLoaded]);

  return <canvas ref={canvas} aria-hidden="true" className="fixed inset-x-0 top-0 -z-10 h-lvh w-full" />;
}
