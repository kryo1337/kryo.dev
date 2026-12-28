import type { ReactNode } from 'react';
import { TITLE } from '@/ui/styles';
import { useOpening } from '../scene/opening';

export const SCREEN_PADDING =
  '[--pad:1.5rem] max-md:[--pad:0.75rem] [@media(max-height:500px)]:[--pad:0.75rem] px-[max(var(--pad),env(safe-area-inset-left),env(safe-area-inset-right))] pt-[max(var(--pad),env(safe-area-inset-top))] pb-[max(var(--pad),env(safe-area-inset-bottom))]';

const LOOK = {
  dark: 'invisible opacity-0',
  opening: 'transition-[opacity,visibility] delay-[600ms] duration-[400ms]',
  open: 'bg-[#08080c]/55 transition-[background-color,backdrop-filter] duration-500 pointer-fine:backdrop-blur-[3px]',
};

export function MenuOverlay({ children }: { children: ReactNode }) {
  return (
    <div className={`${SCREEN_PADDING} absolute inset-0 z-30 flex items-center justify-center overflow-y-auto ${LOOK[useOpening()]}`}>
      {children}
    </div>
  );
}

export function MenuTitle({ note, children }: { note: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-5 text-center max-md:gap-4 [@media(max-height:500px)]:gap-4">
      <h1 className={`${TITLE} text-[48px] max-md:text-[24px] [@media(max-height:500px)]:text-[24px]`}>{children}</h1>
      <p className="font-tui text-[22px] leading-none text-[#c9c9d2] [text-shadow:2px_2px_0_#000]">{note}</p>
    </div>
  );
}
