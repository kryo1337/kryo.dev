import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { TITLE } from '@/ui/styles';
import { keyLabel, Settings, useSettings } from '../player/settings';
import { useTouch } from '../player/touch';
import KeyCap from '../ui/KeyCap';
import { openPointMap } from './pointMap';

const HINT_MS = 5000;

type Hint = [string, string, string];

function hints({ binds, toggleSprint }: Settings): Hint[] {
  return [
    toggleSprint
      ? ['Press', keyLabel(binds.sprint), 'to toggle sprint on and off']
      : ['Hold', keyLabel(binds.sprint), 'to sprint'],
    ['Hold', keyLabel(binds.sneak), 'to sneak and stay on ledges'],
    ['Walk up to a table and press', keyLabel(binds.interact), 'to open the project'],
    ['Press', 'Esc', 'to pause and rebind your keys'],
  ];
}

const TOUCH_HINTS: Hint[] = [
  ['Push the stick', 'far forward', 'to sprint'],
  ['Tap', 'Sneak', 'to sneak and stay on ledges'],
  ['Walk up to a table and tap', 'Inspect', 'to open the project'],
  ['Tap', 'Jump', 'twice to fly'],
];

function subscribeHint(onChange: () => void) {
  const id = setInterval(onChange, 500);
  return () => clearInterval(id);
}

export default function WorldLoader({ stage, detail, progress }: { stage: string; detail?: string; progress: number }) {
  const settings = useSettings();
  const tick = useSyncExternalStore(subscribeHint, () => Math.floor(Date.now() / HINT_MS), () => 0);
  const list = useTouch() ? TOUCH_HINTS : hints(settings);
  const [before, key, after] = list[tick % list.length];
  const percent = Math.floor(progress);
  const sky = useRef<HTMLDivElement>(null);
  const map = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const points = openPointMap();
    if (!points || !sky.current || !map.current) return;
    const box = map.current;
    points.canvas.className = 'size-full';
    sky.current.append(points.canvas);
    const size = new ResizeObserver(() => points.place(box.getBoundingClientRect()));
    size.observe(box);
    size.observe(sky.current);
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
        <span>{before}</span>
        <KeyCap>{key}</KeyCap>
        <span>{after}</span>
      </p>
    </div>
  );
}
