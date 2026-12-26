import type { ReactNode } from 'react';
import { TITLE } from '@/ui/styles';

export function MenuOverlay({ children }: { children: ReactNode }) {
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center overflow-y-auto bg-[#08080c]/55 p-6 backdrop-blur-[3px]">
      {children}
    </div>
  );
}

export function MenuTitle({ note, children }: { note: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-5">
      <h1 className={`${TITLE} text-[48px]`}>{children}</h1>
      <p className="font-tui text-[22px] leading-none text-[#c9c9d2] [text-shadow:2px_2px_0_#000]">{note}</p>
    </div>
  );
}
