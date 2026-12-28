import { type CSSProperties, lazy, type ReactNode, Suspense, type SyntheticEvent, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { type Project, screenImage } from '@/projects';
import { statusLabels } from '@/ui/status';
import type { MachineSpot } from '../map';
import { isBound } from '../player/controls';
import { keyLabel, useSettings } from '../player/settings';
import { TOUCH } from '../player/touch';
import { SCREEN_PADDING } from '../ui/Menu';
import { closeHologram, coverShot, type Layout, openHologram, placeHologram } from './reading';

const ImageLightbox = lazy(() => import('@/ui/ImageLightbox'));

const BUTTON =
  'inline-flex h-11 items-center justify-center gap-3 border-2 px-5 font-minecraft text-[14px] leading-none whitespace-nowrap outline-none select-none tall:h-14 tall:px-7 tall:text-[18px] max-sm:flex-1 max-sm:px-1 max-[380px]:text-[12px]';
const LINE = `${BUTTON} cursor-pointer border-[#ffb35c]/60 bg-[#ff9e38]/10 text-[#ffeccb] hover:border-[#ffe3b0] hover:bg-[#ffb35c] hover:text-[#1c0e05] hover:[text-shadow:none] focus-visible:border-[#ffe3b0] focus-visible:bg-[#ffb35c] focus-visible:text-[#1c0e05] focus-visible:[text-shadow:none] active:bg-[#d98a35]`;
const FULL = `${BUTTON} cursor-pointer border-[#ffd08a] bg-[#ffb35c] text-[#1c0e05] [text-shadow:none] hover:border-white hover:bg-[#ffe3b0] focus-visible:border-white focus-visible:bg-[#ffe3b0] active:bg-[#d98a35]`;
const OFF = `${BUTTON} cursor-not-allowed border-[#ffb35c]/20 text-[#ffeccb]/40`;
const FOCUS = 'outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffe3b0]';

const CONTROLS = 'a, button';
const PRESSES = ['Enter', 'NumpadEnter', 'Space'];

const pressesControl = ({ code, target }: KeyboardEvent) => PRESSES.includes(code) && target instanceof Element && target.closest(CONTROLS) !== null;

const showSmallPicture = ({ currentTarget }: SyntheticEvent<HTMLImageElement>) => currentTarget.removeAttribute('srcset');

const appear = (order: number) => ({ '--order': order }) as CSSProperties;

function OutsideLink({ href, className, children }: { href?: string; className: string; children: ReactNode }) {
  if (!href) return <button type="button" disabled className={OFF}>{children}</button>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
    </a>
  );
}

export default function ProjectPanel({ machine, project, onClose }: { machine: MachineSpot; project: Project; onClose: () => void }) {
  const [zoomed, setZoomed] = useState(false);
  const { binds } = useSettings();
  const view = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLButtonElement>(null);
  const pressedOutside = useRef(false);
  const screen = screenImage(project.image);

  useLayoutEffect(() => {
    const parts = [view.current!, panel.current!, picture.current!];
    const placed = (): Layout => {
      const [whole, frame, shot] = parts.map((part) => part.getBoundingClientRect());
      return { view: whole, panel: frame, shot };
    };
    openHologram(machine, placed());
    parts[1].focus({ preventScroll: true });
    const resized = new ResizeObserver(() => placeHologram(placed()));
    parts.forEach((part) => resized.observe(part));
    return () => {
      resized.disconnect();
      closeHologram();
    };
  }, [machine]);

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    const escape = e.code === 'Escape';
    if (isBound('interact', e.code) && !zoomed && !e.repeat && !pressesControl(e)) {
      e.stopPropagation();
      onClose();
    }
    if (!escape || !(zoomed || e.repeat)) return;
    e.stopPropagation();
    if (!e.repeat) setZoomed(false);
  });

  useLayoutEffect(() => {
    const keyDown = (e: KeyboardEvent) => onKey(e);
    window.addEventListener('keydown', keyDown, true);
    return () => window.removeEventListener('keydown', keyDown, true);
  }, []);

  useEffect(() => {
    if (!zoomed) return;
    const button = picture.current;
    return () => button?.focus();
  }, [zoomed]);

  return (
    <>
      <div
        ref={view}
        inert={zoomed}
        className={`${SCREEN_PADDING} absolute inset-0 z-30 flex items-center justify-center overflow-hidden`}
        onPointerDown={(e) => {
          pressedOutside.current = e.target === e.currentTarget;
        }}
        onClick={(e) => {
          if (pressedOutside.current && e.target === e.currentTarget) onClose();
        }}
      >
        <div
          ref={panel}
          role="dialog"
          aria-modal="true"
          aria-labelledby="project-title"
          tabIndex={-1}
          className="world-hologram relative flex max-h-full w-full max-w-[min(2240px,150dvh)] flex-col text-[#f3e2c6] outline-none max-lg:max-w-[1000px]"
        >
          <div className="world-hologram-part flex shrink-0 flex-wrap items-center justify-between gap-x-6 gap-y-2 px-6 pt-5 pb-4 tall:px-9 tall:pt-8 max-md:px-4 max-md:pt-4 max-md:pb-3 short:pt-3 short:pb-2" style={appear(0)}>
            <h2 id="project-title" className="min-w-0 break-words font-minecraft text-[22px] leading-[1.3] text-[#ffeccb] tall:text-[30px] max-md:text-[16px] short:text-[16px]">
              {project.title}
            </h2>
            <ul className="flex flex-wrap gap-x-5 gap-y-1">
              {statusLabels(project).map(({ label, color }) => (
                <li key={label} className="flex items-center gap-2.5 font-tui text-[22px] leading-none tall:text-[28px]" style={{ color }}>
                  <span aria-hidden className="size-2.5 bg-current shadow-[0_0_8px_currentColor]" />
                  {label}
                </li>
              ))}
            </ul>
          </div>

          <div className="grid min-h-0 flex-1 gap-x-7 gap-y-5 overflow-y-auto px-6 pb-1 [scrollbar-color:#ffb35c66_transparent] lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)] tall:gap-x-10 tall:px-9 max-md:px-4 short:grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)] short:gap-x-5">
            <button
              ref={picture}
              type="button"
              onClick={() => setZoomed(true)}
              aria-label={`Enlarge ${project.title} screenshot`}
              className={`relative block aspect-[16/9] w-full cursor-zoom-in self-start transition hover:brightness-115 ${FOCUS}`}
            >
              <img
                src={screen}
                srcSet={`${screen} 960w, ${project.image} 1920w`}
                sizes="(min-width: 64rem) min(1230px, 95dvh, 62vw), 95vw"
                alt=""
                onError={showSmallPicture}
                onAnimationEnd={coverShot}
                className="world-hologram-picture absolute inset-0 h-full w-full bg-contain bg-center bg-no-repeat object-contain"
                style={{ backgroundImage: `url(${screen})` }}
              />
            </button>
            <div className="flex min-w-0 flex-col gap-4 tall:gap-6 short:gap-2.5">
              <p className="world-hologram-part font-tui text-[24px] leading-none text-[#ffb35c] tall:text-[32px] short:text-[20px]" style={appear(1)}>
                {project.tagline}
              </p>
              <p className="world-hologram-part font-tui text-[24px] leading-[1.25] tall:text-[32px] max-lg:text-[22px] short:text-[19px] short:leading-[1.15]" style={appear(2)}>
                {project.description}
              </p>
              <ul className="world-hologram-part mt-auto flex flex-wrap gap-2 short:gap-1.5" style={appear(3)}>
                {project.tags.map((tag) => (
                  <li key={tag} className="border border-[#ffb35c]/45 bg-[#ff9e38]/10 px-2.5 pt-1 pb-1.5 font-tui text-[20px] leading-none text-[#ffd9a0] tall:text-[26px] short:px-1.5 short:text-[17px]">
                    {tag}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="world-hologram-part flex shrink-0 flex-wrap items-center gap-3 px-6 pt-5 pb-6 tall:px-9 tall:pt-7 tall:pb-9 max-md:gap-2 max-md:px-4 max-md:pt-4 max-md:pb-4 short:pt-3 short:pb-3" style={appear(4)}>
            <OutsideLink href={project.link} className={FULL}>
              Visit
            </OutsideLink>
            <OutsideLink href={project.repo} className={LINE}>
              GitHub
            </OutsideLink>
            <button type="button" onClick={onClose} className={`${LINE} ml-auto`}>
              Close
              {!TOUCH && <kbd className="border border-current px-1.5 pb-0.5 font-tui text-[18px] leading-none opacity-70 tall:text-[24px]">{keyLabel(binds.interact)}</kbd>}
            </button>
          </div>
        </div>
      </div>
      <Suspense>
        <ImageLightbox image={zoomed ? { src: project.image, alt: project.title, placeholder: screen } : null} onClose={() => setZoomed(false)} />
      </Suspense>
    </>
  );
}
