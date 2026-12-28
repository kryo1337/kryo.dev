import { useLayoutEffect, useRef } from 'react';
import { TITLE } from '@/ui/styles';
import KeyCap from '../ui/KeyCap';
import { openPointMap } from './pointMap';

export default function WorldLoader({ stage, detail, progress }: { stage: string; detail?: string; progress: number }) {
  const percent = Math.floor(progress);
  const sky = useRef<HTMLDivElement>(null);
  const map = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const points = openPointMap();
    if (!points || !sky.current || !map.current) return;
    const [box, room] = [map.current, sky.current];
    points.canvas.className = 'size-full';
    room.append(points.canvas);
    const size = new ResizeObserver(() => {
      const ratio = Math.min(2, window.devicePixelRatio);
      const { x, y, width } = box.getBoundingClientRect();
      points.place({ width: Math.round(room.clientWidth * ratio), height: Math.round(room.clientHeight * ratio), ratio, box: { x, y, width } });
    });
    size.observe(box);
    size.observe(room);
    return () => size.disconnect();
  }, []);

  return (
    <div className="page-text fixed inset-0 flex flex-col items-center justify-center bg-background p-6">
      <div ref={sky} aria-hidden="true" className="absolute inset-0" />
      <div className="relative flex flex-col items-center gap-8 max-md:gap-6 [@media(max-height:600px)]:pb-16 [@media(max-height:500px)]:gap-4 [@media(max-height:500px)]:pb-8">
        <h1 className={`${TITLE} text-[32px] whitespace-nowrap max-[440px]:text-[24px] [@media(max-height:500px)]:text-[24px]`}>
          kryo&apos;s world
        </h1>
        <div ref={map} className="size-[min(86vw,54vh)] [@media(max-height:500px)]:size-[42vh]" />
        <div className="flex flex-col items-center gap-3 [@media(max-height:500px)]:gap-2">
          <p
            role="progressbar"
            aria-label={stage}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="font-minecraft text-[20px] leading-none text-white [@media(max-height:500px)]:text-[16px]"
          >
            {percent}%
          </p>
          <p className="flex h-5 items-center gap-3 font-tui text-[20px] leading-none text-foreground" aria-live="polite">
            <span>{stage}</span>
            {detail && <span className="text-[#9d989e]">{detail}</span>}
          </p>
        </div>
      </div>

      <p className="absolute inset-x-0 bottom-8 flex flex-wrap items-center justify-center gap-2 px-6 font-tui text-[22px] leading-none text-foreground [@media(max-height:500px)]:bottom-[max(0.75rem,env(safe-area-inset-bottom))]">
        <span className="text-[#9d989e]">Tip:</span>
        <span>Use</span>
        <KeyCap>Teleport</KeyCap>
        <span>in the menu to jump to any hologram</span>
      </p>
    </div>
  );
}
