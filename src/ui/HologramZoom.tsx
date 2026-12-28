import { type KeyboardEvent as Key, useCallback, useEffect, useLayoutEffect, useRef } from 'react';

const OPEN_MS = 340;
const CLOSE_MS = 240;
const EASE = 'cubic-bezier(0.2, 0.9, 0.25, 1)';

export interface Zoomed {
  src: string;
  alt: string;
  placeholder: string;
  from: () => HTMLElement;
}

const spotOf = ({ left, top, width, height }: DOMRect) => ({
  inset: 'auto',
  margin: '0',
  left: `${left}px`,
  top: `${top}px`,
  width: `${width}px`,
  height: `${height}px`,
});

export default function HologramZoom({ zoomed, gold, onClose }: { zoomed: Zoomed; gold?: boolean; onClose: () => void }) {
  const { src, alt, placeholder, from } = zoomed;
  const root = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const shade = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLSpanElement>(null);
  const closing = useRef(false);

  const move = useCallback((start: DOMRect, end: DOMRect, opening: boolean) => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timing: KeyframeAnimationOptions = { duration: still ? 0 : opening ? OPEN_MS : CLOSE_MS, easing: EASE, fill: opening ? 'none' : 'forwards' };
    const seen = opening ? '0' : getComputedStyle(shade.current!).opacity;
    box.current!.getAnimations().forEach((animation) => animation.cancel());
    shade.current!.getAnimations().forEach((animation) => animation.cancel());
    shade.current!.animate({ opacity: [seen, opening ? '1' : '0'] }, timing);
    if (gold) frame.current!.animate({ opacity: opening ? [0, 1] : [1, 0] }, timing);
    return box.current!.animate([spotOf(start), spotOf(end)], timing);
  }, [gold]);

  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    move(box.current!.getBoundingClientRect(), from().getBoundingClientRect(), false).finished.then(onClose, () => {});
  }, [from, move, onClose]);

  useLayoutEffect(() => {
    closing.current = false;
    const { style } = from();
    style.visibility = 'hidden';
    move(from().getBoundingClientRect(), box.current!.getBoundingClientRect(), true);
    root.current!.focus({ preventScroll: true });
    return () => {
      style.visibility = '';
    };
  }, [from, move]);

  useEffect(() => {
    const keyDown = (event: KeyboardEvent) => {
      if (event.code !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) close();
    };
    const node = root.current!;
    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey) return;
      event.preventDefault();
      close();
    };
    window.addEventListener('keydown', keyDown, true);
    node.addEventListener('wheel', wheel, { passive: false });
    return () => {
      window.removeEventListener('keydown', keyDown, true);
      node.removeEventListener('wheel', wheel);
    };
  }, [close]);

  const press = (event: Key) => {
    if (event.key === 'Tab') event.preventDefault();
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    close();
  };

  return (
    <div
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-label={alt}
      tabIndex={-1}
      onClick={close}
      onKeyDown={press}
      className="fixed inset-0 z-50 cursor-zoom-out touch-pinch-zoom outline-none"
    >
      <div ref={shade} className={`absolute inset-0 ${gold ? 'bg-[#080503]/80' : 'bg-[#090608]/75'}`} />
      <div
        ref={box}
        className="fixed inset-0 m-auto aspect-video w-[min(94vw,calc(90dvh*16/9))]"
      >
        <span ref={frame} className={`hologram-frame ${gold ? 'hologram-frame-gold' : ''}`} />
        <img src={src} alt={alt} decoding="async" className="absolute inset-0 size-full object-contain text-transparent" style={{ background: `center / contain no-repeat url(${placeholder})` }} />
      </div>
    </div>
  );
}
