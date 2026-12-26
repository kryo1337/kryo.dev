import { ReactNode, useSyncExternalStore } from 'react';
import { keyLabel, Settings, useSettings } from './player/settings';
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
    ['Walk up to a machine and press', keyLabel(binds.interact), 'to inspect it'],
    ['Press', 'Esc', 'to pause and rebind your keys'],
  ];
}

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
  const list = hints(settings);
  const [before, key, after] = list[tick % list.length];
  const percent = Math.floor(progress);

  return (
    <div style={BACKGROUND} className="fixed inset-0 flex flex-col items-center justify-center p-6">
      <div className="flex flex-col items-center gap-8 [@media(min-height:820px)]:gap-10">
        <h1 className="font-minecraft text-[32px] leading-none text-mauve [text-shadow:4px_4px_0_#420812]">
          kryo&apos;s world
        </h1>

        <div className="flex flex-col items-center gap-3">
          <p className="font-minecraft text-[16px] leading-none text-white [text-shadow:2px_2px_0_#2a2a2a]">{percent}%</p>
          <div
            role="progressbar"
            aria-label={stage}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="size-[270px] border-2 border-black bg-[#141418] p-2 shadow-[inset_2px_2px_0_#0c0c0e,inset_-2px_-2px_0_#34343a] [@media(min-height:820px)]:size-[395px]"
          >
            {map}
          </div>
          <p className="flex h-5 items-center gap-3 font-tui text-[20px] leading-none text-[#c8c8d0] [text-shadow:2px_2px_0_#111]" aria-live="polite">
            <span>{stage}</span>
            {detail && <span className="text-[#8a8a94]">{detail}</span>}
          </p>
        </div>
      </div>

      <p className="absolute inset-x-0 bottom-8 flex flex-wrap items-center justify-center gap-2 px-6 font-tui text-[22px] leading-none text-[#c8c8d0] [text-shadow:2px_2px_0_#111]">
        <span className="text-[#8a8a94]">Tip:</span>
        <span>{before}</span>
        <KeyCap>{key}</KeyCap>
        <span>{after}</span>
      </p>
    </div>
  );
}
