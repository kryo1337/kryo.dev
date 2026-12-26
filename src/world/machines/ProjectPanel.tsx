import { lazy, Suspense, useEffect, useEffectEvent, useRef, useState } from 'react';
import { Project } from '@/projects';
import Panel from '@/ui/Panel';
import { Button, LinkButton } from '@/ui/Button';
import { statusLabels } from '@/ui/status';
import { SCREEN_PADDING } from '../ui/Menu';
import { screenImage } from './screens';

const ImageLightbox = lazy(() => import('@/ui/ImageLightbox'));
const BUTTON = 'max-sm:flex-1 max-sm:px-1 max-[380px]:text-[12px]';

export default function ProjectPanel({
  project,
  onClose,
}: {
  project: Project;
  onClose: () => void;
}) {
  const [zoomed, setZoomed] = useState(false);
  const zoomRef = useRef<HTMLButtonElement>(null);
  const screen = screenImage(project.image);

  const onEscape = useEffectEvent((e: KeyboardEvent) => {
    if (e.code !== 'Escape' || !(zoomed || e.repeat)) return;
    e.stopPropagation();
    if (!e.repeat) setZoomed(false);
  });

  useEffect(() => {
    const keyDown = (e: KeyboardEvent) => onEscape(e);
    window.addEventListener('keydown', keyDown, true);
    return () => window.removeEventListener('keydown', keyDown, true);
  }, []);

  useEffect(() => {
    if (!zoomed) return;
    const button = zoomRef.current;
    return () => button?.focus();
  }, [zoomed]);

  return (
    <>
      <div
        inert={zoomed}
        className={`${SCREEN_PADDING} absolute inset-0 z-30 flex items-center justify-center bg-[#08080c]/60 pointer-fine:backdrop-blur-[2px]`}
        onClick={onClose}
      >
        <div role="dialog" aria-modal="true" aria-labelledby="project-title" className="flex max-h-full w-full max-w-[1280px]">
          <Panel
            title={project.title}
            titleId="project-title"
            className="w-full"
            onClick={(e) => e.stopPropagation()}
            aside={
              <ul className="flex flex-wrap gap-x-3 gap-y-1">
                {statusLabels(project).map(({ label, color }) => (
                  <li key={label} className="font-tui text-[22px] leading-none [text-shadow:2px_2px_0_#000]" style={{ color }}>
                    [{label}]
                  </li>
                ))}
              </ul>
            }
            footer={
              <>
                {project.link ? (
                  <LinkButton href={project.link} external accent className={BUTTON}>
                    Visit
                  </LinkButton>
                ) : (
                  <Button disabled className={BUTTON}>Visit</Button>
                )}
                {project.repo ? (
                  <LinkButton href={project.repo} external className={BUTTON}>
                    GitHub
                  </LinkButton>
                ) : (
                  <Button disabled className={BUTTON}>GitHub</Button>
                )}
                <Button onClick={onClose} autoFocus className={`ml-auto ${BUTTON}`}>
                  Close
                </Button>
              </>
            }
            bodyClassName="grid gap-5 lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)] [@media(max-height:500px)]:grid-cols-2"
          >
            <button
              ref={zoomRef}
              type="button"
              onClick={() => setZoomed(true)}
              aria-label={`Enlarge ${project.title} screenshot`}
              className="relative block aspect-[16/9] w-full cursor-zoom-in self-start border-2 border-black bg-black shadow-[0_0_0_2px_#4a4a56] transition hover:brightness-110 focus-visible:border-white focus-visible:outline-2 focus-visible:outline-white"
            >
              <img decoding="async" src={screen} alt="" className="absolute inset-0 h-full w-full object-contain" />
            </button>
            <div className="flex min-w-0 flex-col gap-4">
              <p className="font-tui text-[22px] leading-none text-muted">{project.tagline}</p>
              <p className="font-tui text-[22px] leading-snug text-[#dcdce4]">{project.description}</p>
              <ul className="mt-auto flex flex-wrap gap-1.5">
                {project.tags.map((tag) => (
                  <li
                    key={tag}
                    className="border-2 border-black bg-[#34343e] px-2 pb-1 pt-0.5 font-tui text-[18px] leading-none text-[#c9c9d2] shadow-[inset_2px_2px_0_#4b4b58]"
                  >
                    {tag}
                  </li>
                ))}
              </ul>
            </div>
          </Panel>
        </div>
      </div>
      <Suspense>
        <ImageLightbox
          image={zoomed ? { src: project.image, alt: project.title, placeholder: screen } : null}
          onClose={() => setZoomed(false)}
        />
      </Suspense>
    </>
  );
}
