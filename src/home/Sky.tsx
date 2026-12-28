import { useEffect, useRef } from 'react';
import type { Show } from './sky/start';

export default function Sky({ playing }: { playing: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const show = useRef<Show>(null);
  const latest = useRef(playing);

  useEffect(() => {
    latest.current = playing;
    show.current?.setPlaying(playing);
  }, [playing]);

  useEffect(() => {
    let gone = false;
    const begin = async () => {
      const { startSky } = await import('./sky/start');
      if (!gone && canvas.current) show.current = startSky(canvas.current, latest.current);
    };
    if (document.readyState === 'complete') begin();
    else window.addEventListener('load', begin, { once: true });
    return () => {
      gone = true;
      window.removeEventListener('load', begin);
      show.current?.stop();
      show.current = null;
    };
  }, []);

  return <canvas ref={canvas} aria-hidden="true" className="fixed inset-x-0 top-0 -z-10 h-lvh w-full" />;
}
