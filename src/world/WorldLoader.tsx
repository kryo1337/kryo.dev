import { ReactNode, useSyncExternalStore } from 'react';
import { keyLabel, Settings, useSettings } from './player/settings';
import { useTouch } from './player/touch';
import KeyCap from './ui/KeyCap';
import { tiledBackground } from '@/ui/styles';

const HINT_MS = 5000;
const BACKGROUND = tiledBackground('dirt', 0.74);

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

export default function WorldLoader({
  stage,
  detail,
  progress,
  map,
}: {
  stage: string;
  detail?: string;
  progress: number;
  map?: ReactNode;
}) {
  const settings = useSettings();
  const tick = useSyncExternalStore(subscribeHint, () => Math.floor(Date.now() / HINT_MS), () => 0);
  const list = useTouch() ? TOUCH_HINTS : hints(settings);
  const [before, key, after] = list[tick % list.length];
  const percent = Math.floor(progress);

  return (
    <div style={BACKGROUND} className="fixed inset-0 flex flex-col items-center justify-center p-6">
      <div className="flex flex-col items-center gap-8 [@media(min-height:820px)]:gap-10 max-md:gap-6 [@media(max-height:600px)]:pb-16 [@media(max-height:500px)]:gap-4 [@media(max-height:500px)]:pb-8">
        <h1 className="font-minecraft text-[32px] whitespace-nowrap max-[440px]:text-[24px] [@media(max-height:500px)]:text-[24px] leading-none text-mauve [text-shadow:4px_4px_0_#420812]">
          kryo&apos;s world
        </h1>

        <div className="flex flex-col items-center gap-3 [@media(max-height:500px)]:gap-2">
          <p className="font-minecraft text-[16px] leading-none text-white [text-shadow:2px_2px_0_#2a2a2a]">{percent}%</p>
          <div
            role="progressbar"
            aria-label={stage}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="size-[270px] border-2 border-black bg-[#141418] p-2 shadow-[inset_2px_2px_0_#0c0c0e,inset_-2px_-2px_0_#34343a] [@media(min-height:820px)_and_(min-width:500px)]:size-[395px] [@media(max-height:600px)_and_(max-width:500px)]:size-[180px] [@media(max-height:500px)]:size-[180px]"
          >
            {map}
          </div>
          <p className="flex h-5 items-center gap-3 font-tui text-[20px] leading-none text-[#c8c8d0] [text-shadow:2px_2px_0_#111]" aria-live="polite">
            <span>{stage}</span>
            {detail && <span className="text-[#8a8a94]">{detail}</span>}
          </p>
        </div>
      </div>

      <p className="absolute inset-x-0 bottom-8 [@media(max-height:500px)]:bottom-[max(0.75rem,env(safe-area-inset-bottom))] flex flex-wrap items-center justify-center gap-2 px-6 font-tui text-[22px] leading-none text-[#c8c8d0] [text-shadow:2px_2px_0_#111]">
        <span className="text-[#8a8a94]">Tip:</span>
        <span>{before}</span>
        <KeyCap>{key}</KeyCap>
        <span>{after}</span>
      </p>
    </div>
  );
}
