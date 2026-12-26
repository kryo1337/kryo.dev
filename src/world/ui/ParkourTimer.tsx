import { useSyncExternalStore } from 'react';
import { formatTicks, getRunView, subscribeRun } from '../player/parkour';
import { TOOLTIP } from '@/ui/styles';

export default function ParkourTimer() {
  const run = useSyncExternalStore(subscribeRun, getRunView, () => null);
  if (!run) return null;
  const finished = run.phase === 'finished';
  const newBest = finished && (run.previousBest === null || run.time < run.previousBest);
  return (
    <div className="absolute inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-20 flex flex-col items-center gap-1.5 pointer-events-none">
      <div className={`${TOOLTIP} flex flex-col items-center px-3 pb-1.5 pt-1`}>
        <span
          className={`font-tui text-[30px] leading-none tabular-nums ${finished ? 'text-mauve' : 'text-white'}`}
        >
          {formatTicks(run.time)}
        </span>
        {finished ? (
          <span className={`font-tui text-[20px] leading-none ${newBest ? 'text-[#7cff8a]' : 'text-[#ff8a8a]'}`}>
            {newBest ? 'new best!' : `+${formatTicks(run.time - run.previousBest!)}`}
          </span>
        ) : (
          run.best !== null && (
            <span className="font-tui text-[18px] leading-none text-[#9d9daa]">best {formatTicks(run.best)}</span>
          )
        )}
      </div>
    </div>
  );
}
