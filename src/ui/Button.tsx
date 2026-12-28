import { ButtonHTMLAttributes, ReactNode } from 'react';

type Size = 'xl' | 'lg' | 'md';

const BASE =
  'inline-flex items-center justify-center gap-3 font-minecraft leading-none whitespace-nowrap border-2 outline-none select-none';

const SIZES: Record<Size, string> = {
  xl: 'h-14 px-6 text-[20px] md:h-16 md:px-8 md:text-[24px]',
  lg: 'h-11 px-4 text-[16px]',
  md: 'h-10 px-4 text-[16px]',
};

const ENABLED = 'cursor-pointer active:pt-1';

const GREY =
  'bg-[#6b6b6b] shadow-[inset_2px_2px_0_#a0a0a0,inset_-2px_-2px_0_#434343] [text-shadow:2px_2px_0_#2a2a2a] hover:bg-[#82869a] hover:border-white hover:shadow-[inset_2px_2px_0_#b8bccf,inset_-2px_-2px_0_#55586a] focus-visible:bg-[#82869a] focus-visible:border-white focus-visible:shadow-[inset_2px_2px_0_#b8bccf,inset_-2px_-2px_0_#55586a] active:bg-[#4f4f4f] active:shadow-[inset_2px_2px_0_#2e2e2e,inset_-2px_-2px_0_#6a6a6a] active:hover:bg-[#4f4f4f] active:hover:shadow-[inset_2px_2px_0_#2e2e2e,inset_-2px_-2px_0_#6a6a6a]';

const TONE = {
  normal: `${GREY} border-black text-white`,
  danger: `${GREY} border-[#ff4a4a] text-[#ff6b6b] hover:text-[#ff8a8a] focus-visible:text-[#ff8a8a]`,
  accent:
    'border-black bg-[#ff1f44] text-white shadow-[inset_2px_2px_0_#ff7a90,inset_-2px_-2px_0_#9f132b] [text-shadow:2px_2px_0_#660c1b] hover:bg-[#ff4765] hover:border-white hover:shadow-[inset_2px_2px_0_#ffa0b1,inset_-2px_-2px_0_#bf1733] focus-visible:bg-[#ff4765] focus-visible:border-white focus-visible:shadow-[inset_2px_2px_0_#ffa0b1,inset_-2px_-2px_0_#bf1733] active:bg-[#c71835] active:shadow-[inset_2px_2px_0_#8c1125,inset_-2px_-2px_0_#ff5c78] active:hover:bg-[#c71835] active:hover:shadow-[inset_2px_2px_0_#8c1125,inset_-2px_-2px_0_#ff5c78]',
};

const DISABLED =
  'cursor-not-allowed border-black bg-[#3a3a3a] text-[#8c8c8c] shadow-[inset_2px_2px_0_#4a4a4a,inset_-2px_-2px_0_#2a2a2a] [text-shadow:2px_2px_0_#1c1c1c]';

export function buttonClass({
  size = 'lg',
  danger = false,
  accent = false,
  disabled = false,
}: {
  size?: Size;
  danger?: boolean;
  accent?: boolean;
  disabled?: boolean;
}) {
  const state = disabled ? DISABLED : `${ENABLED} ${danger ? TONE.danger : accent ? TONE.accent : TONE.normal}`;
  return `${BASE} ${SIZES[size]} ${state}`;
}

export function Button({
  size,
  danger,
  accent,
  className = '',
  disabled,
  type = 'button',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { size?: Size; danger?: boolean; accent?: boolean }) {
  return (
    <button
      type={type}
      disabled={disabled}
      className={`${buttonClass({ size, danger, accent, disabled })} ${className}`}
      {...rest}
    />
  );
}

export function LinkButton({
  href,
  external = false,
  size,
  accent,
  className = '',
  children,
}: {
  href: string;
  external?: boolean;
  size?: Size;
  accent?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const cls = `${buttonClass({ size, accent })} ${className}`;
  if (external) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>
        {children}
      </a>
    );
  }
  return (
    <a href={href} className={cls}>
      {children}
    </a>
  );
}
