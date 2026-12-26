import { MouseEventHandler, ReactNode } from 'react';
import { tiledBackground } from './styles';

const FRAME_STYLE = tiledBackground('stone', 0.86);

export default function Panel({
  title,
  titleId,
  aside,
  footer,
  className = '',
  bodyClassName = '',
  onClick,
  children,
}: {
  title: ReactNode;
  titleId?: string;
  aside?: ReactNode;
  footer?: ReactNode;
  className?: string;
  bodyClassName?: string;
  onClick?: MouseEventHandler<HTMLDivElement>;
  children: ReactNode;
}) {
  return (
    <div
      onClick={onClick}
      style={FRAME_STYLE}
      className={`flex max-h-full min-h-0 flex-col border-2 border-black shadow-[inset_2px_2px_0_#5b5b68,inset_-2px_-2px_0_#0b0b0f,0_8px_0_rgba(0,0,0,0.35)] ${className}`}
    >
      <div className="mx-[2px] mt-[2px] flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b-2 border-black bg-black/40 px-5 py-3 max-md:px-3 [@media(max-height:500px)]:py-2 shadow-[0_2px_0_rgba(255,255,255,0.06)]">
        <h2 id={titleId} className="min-w-0 break-words font-minecraft text-[16px] leading-[1.4] text-white [text-shadow:2px_2px_0_#2a2a2a]">
          {title}
        </h2>
        {aside}
      </div>
      <div className={`min-h-0 flex-1 overflow-y-auto px-5 py-4 max-md:px-3 [@media(max-height:500px)]:py-3 ${bodyClassName}`}>{children}</div>
      {footer && (
        <div className="mx-[2px] mb-[2px] flex shrink-0 flex-wrap items-center gap-3 border-t-2 border-black bg-black/30 px-5 py-3 max-md:gap-2 max-md:px-3 [@media(max-height:500px)]:py-2 shadow-[inset_0_2px_0_rgba(255,255,255,0.06)]">
          {footer}
        </div>
      )}
    </div>
  );
}
