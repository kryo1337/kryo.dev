import { ReactNode } from 'react';

export default function KeyCap({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-7 min-w-7 shrink-0 items-center justify-center px-1.5 pb-[3px] font-tui text-[20px] leading-none text-white bg-[#5d5d5d] border-2 border-black shadow-[inset_2px_2px_0_#8e8e8e,inset_0_-4px_0_#363636] [text-shadow:1px_1px_0_#1e1e1e]">
      {children}
    </kbd>
  );
}

export function KeyCombo({ keys }: { keys: string[] }) {
  return (
    <span className="inline-flex items-center gap-1">
      {keys.map((key, i) => (
        <KeyCap key={`${key}${i}`}>{key}</KeyCap>
      ))}
    </span>
  );
}
