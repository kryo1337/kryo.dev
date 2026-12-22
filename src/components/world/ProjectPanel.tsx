'use client';

import Image from 'next/image';
import { Project } from '@/lib/data';
import Panel from './ui/Panel';
import { Button, LinkButton } from './ui/Button';
import { statusLabels } from './ui/status';

export default function ProjectPanel({
  project,
  onClose,
}: {
  project: Project;
  onClose: () => void;
}) {
  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center bg-[#08080c]/60 p-6 backdrop-blur-[2px]"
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
                <LinkButton href={project.link} external accent>
                  Visit
                </LinkButton>
              ) : (
                <Button disabled>Visit</Button>
              )}
              {project.repo ? (
                <LinkButton href={project.repo} external>
                  GitHub
                </LinkButton>
              ) : (
                <Button disabled>GitHub</Button>
              )}
              <Button onClick={onClose} autoFocus className="ml-auto">
                Close
              </Button>
            </>
          }
          bodyClassName="grid gap-5 lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]"
        >
          <div className="relative aspect-[16/9] w-full self-start border-2 border-black bg-black shadow-[0_0_0_2px_#4a4a56]">
            <Image
              src={project.image}
              alt={project.title}
              fill
              sizes="(max-width: 1024px) 90vw, 800px"
              className="object-contain"
            />
          </div>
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
  );
}
