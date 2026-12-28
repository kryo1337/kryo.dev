import { TOUCH } from '../player/touch';
import { TOOLTIP } from '@/ui/styles';

export default function ResumeHint({ onResume }: { onResume: () => void }) {
  return (
    <button
      type="button"
      onClick={onResume}
      className="group absolute inset-0 z-30 flex cursor-pointer items-end justify-center bg-black/25 pb-12 outline-none transition-opacity delay-200 starting:opacity-0"
    >
      <span
        className={`${TOOLTIP} px-4 py-3 font-minecraft text-[16px] leading-none text-white [text-shadow:2px_2px_0_#2a2a2a] group-hover:border-white group-focus-visible:border-white`}
      >
        {TOUCH ? 'Tap' : 'Click'} to resume
      </span>
    </button>
  );
}
