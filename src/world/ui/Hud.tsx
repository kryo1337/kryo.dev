import { CSSProperties } from 'react';
import { BLOCK_DEFS, BlockId, isSlab, isStair, WALL_POST_IDS } from '../map';
import { PALETTE } from '../build/palette';
import { useFlying, useSprintLatch } from '../player/controls';
import { TOUCH } from '../player/touch';
import { keyLabel, useSettings } from '../player/settings';
import KeyCap from './KeyCap';
import ParkourTimer from './ParkourTimer';
import { TOOLTIP } from '@/ui/styles';

const HOTBAR_RADIUS = 4;
const STATUS_CORNER = TOUCH
  ? 'left-[max(1.5rem,calc(0.75rem+env(safe-area-inset-left)))] top-[max(1.5rem,calc(0.75rem+env(safe-area-inset-top)))]'
  : 'left-3 top-3';

const BUILD_KEYS: [string, string][] = [
  ['Scroll', 'block'],
  ['LMB', 'break'],
  ['RMB', 'place'],
  ['MMB', 'pick'],
  ['Space x2', 'fly'],
  ['B', 'exit'],
];

const WALL_POSTS = new Set<BlockId>(WALL_POST_IDS);

function iconClip(id: BlockId) {
  if (isSlab(id)) return 'inset(50% 0 0 0)';
  if (isStair(id)) return 'polygon(0 50%, 50% 50%, 50% 0, 100% 0, 100% 100%, 0 100%)';
  if (WALL_POSTS.has(id)) return 'inset(0 25%)';
  if (id === 'banner') return 'inset(0 12.5%)';
}

function blockStyle(id: BlockId): CSSProperties {
  const def = BLOCK_DEFS[id];
  return {
    backgroundImage: `url(${def.side})`,
    backgroundSize: '100% 100%',
    imageRendering: 'pixelated',
    clipPath: iconClip(id),
    ...(def.tint ? { backgroundColor: def.tint, backgroundBlendMode: 'multiply' } : {}),
  };
}

function Crosshair() {
  return (
    <svg
      width="8"
      height="8"
      viewBox="0 0 8 8"
      aria-hidden
      className="absolute left-1/2 top-1/2 z-20 -ml-1 -mt-1 pointer-events-none"
    >
      <circle cx="4" cy="4" r="3" fill="#ffffff" stroke="#000000" />
    </svg>
  );
}

function Hotbar({ selected }: { selected: number }) {
  const slots = Array.from({ length: HOTBAR_RADIUS * 2 + 1 }, (_, i) => {
    const index = (selected + i - HOTBAR_RADIUS + PALETTE.length * 2) % PALETTE.length;
    return { index, id: PALETTE[index] };
  });
  return (
    <div className="absolute inset-x-0 bottom-4 z-20 flex flex-col items-center gap-2 pointer-events-none">
      <p className={`${TOOLTIP} px-2 py-1 font-tui text-[22px] leading-none text-white`}>{PALETTE[selected]}</p>
      <div className="flex border-2 border-black bg-black/55 p-[2px] shadow-[inset_2px_2px_0_rgba(255,255,255,0.12)]">
        {slots.map(({ index, id }) => (
          <div
            key={index}
            className={`relative m-[2px] h-11 w-11 border-2 ${
              index === selected ? 'border-white shadow-[0_0_0_2px_#000]' : 'border-[#3c3c44]'
            }`}
          >
            <div className="absolute inset-[4px]" style={blockStyle(id)} />
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 font-tui text-[18px] leading-none text-white/85 [text-shadow:1px_1px_0_#000]">
        {BUILD_KEYS.map(([key, action]) => (
          <span key={key} className="inline-flex items-center gap-1.5">
            <KeyCap>{key}</KeyCap>
            {action}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function Hud({
  prompt,
  buildMode,
  selected,
  onInspect,
}: {
  prompt: string | null;
  buildMode: boolean;
  selected: number;
  onInspect: () => void;
}) {
  const { binds, toggleSprint } = useSettings();
  const sprintLatched = useSprintLatch();
  const flying = useFlying();
  return (
    <>
      {!TOUCH && <Crosshair />}
      <ParkourTimer />
      <div className={`${STATUS_CORNER} absolute z-20 flex flex-col items-start gap-1 pointer-events-none`}>
        {toggleSprint && sprintLatched && (
          <div className={`${TOOLTIP} px-2 pb-1 pt-0.5 font-tui text-[20px] leading-none text-white/90`}>[toggled sprint]</div>
        )}
        {flying && <div className={`${TOOLTIP} px-2 pb-1 pt-0.5 font-tui text-[20px] leading-none text-white/90`}>[fly]</div>}
      </div>
      {prompt !== null && TOUCH && (
        <div className="pointer-events-none absolute inset-x-0 bottom-6 z-20 flex justify-center portrait:bottom-52">
          <button
            type="button"
            onClick={onInspect}
            onTouchEnd={(e) => {
              e.preventDefault();
              onInspect();
            }}
            className={`${TOOLTIP} pointer-events-auto touch-none px-4 py-3 font-tui text-[22px] leading-none text-white active:border-white`}
          >
            Inspect <span className="text-mauve">{prompt}</span>
          </button>
        </div>
      )}
      {prompt !== null && !TOUCH && (
        <div
          className={`absolute inset-x-0 z-20 flex justify-center pointer-events-none ${buildMode ? 'bottom-44' : 'bottom-24'}`}
        >
          <div className={`${TOOLTIP} flex items-center gap-3 px-3 py-2`}>
            <KeyCap>{keyLabel(binds.interact)}</KeyCap>
            <span className="font-tui text-[22px] leading-none text-white">
              Inspect <span className="text-mauve">{prompt}</span>
            </span>
          </div>
        </div>
      )}
      {buildMode && <Hotbar selected={selected} />}
    </>
  );
}
