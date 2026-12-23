"use client";

import { KeyboardEvent, useRef, useState } from "react";
import Image from "next/image";
import { Button, LinkButton } from "@/components/world/ui/Button";
import { statusLabels } from "@/components/world/ui/status";
import { Project } from "@/lib/data";

const pad = (n: number) => String(n).padStart(2, "0");
const thumb = (image: string) => image.replace("/images/", "/images/thumbs/");

const rowCols = "grid-cols-[auto_minmax(0,1fr)] md:grid-cols-[48px_128px_minmax(0,1fr)_120px]";
const linksCol = "w-[180px] shrink-0";
const linksVisibility = "hidden xl:flex";

function StatusLabels({ project }: { project: Project }) {
  const labels = statusLabels(project);
  return (
    <span
      className={`col-start-2 row-start-1 flex flex-col items-end pt-[3px] text-[16px] leading-tight min-[380px]:text-[18px] md:pt-0 md:col-auto md:row-auto md:flex-row md:flex-wrap md:items-start md:gap-x-2 md:text-[20px] ${labels.length > 1 ? "row-span-2" : ""}`}
    >
      {labels.map(({ label, soft }) => (
        <span key={label} style={{ color: soft }} className="whitespace-nowrap">
          [{label}]
        </span>
      ))}
    </span>
  );
}

function RowLinks({ project }: { project: Project }) {
  return (
    <>
      {project.link && (
        <a href={project.link} target="_blank" rel="noopener noreferrer" className="cmd-tui text-[20px] text-mauve">
          [visit]
        </a>
      )}
      {project.repo && (
        <a href={project.repo} target="_blank" rel="noopener noreferrer" className="cmd-tui text-[20px] text-foreground">
          [github]
        </a>
      )}
    </>
  );
}

function PreviewButtons({ project }: { project: Project }) {
  return (
    <div className="flex flex-wrap gap-3">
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
    </div>
  );
}

export default function ProjectBrowser({
  projects,
  onZoom,
}: {
  projects: Project[];
  onZoom: (project: Project) => void;
}) {
  const [selected, setSelected] = useState(0);
  const previewRef = useRef<HTMLElement>(null);
  const current = projects[selected];

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const rows = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("button[data-row]")];
    const index = rows.indexOf(e.target as HTMLButtonElement);
    if (index < 0) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = (index + (e.key === "ArrowDown" ? 1 : -1) + projects.length) % projects.length;
      setSelected(next);
      rows[next].focus({ preventScroll: true });
      rows[next].scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter" && projects[index].link) {
      e.preventDefault();
      window.open(projects[index].link, "_blank", "noopener,noreferrer");
    }
  };

  const pick = (index: number) => {
    setSelected(index);
    if (!window.matchMedia("(max-width: 1023px)").matches) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    previewRef.current?.scrollIntoView({ block: "start", behavior: still ? "auto" : "smooth" });
  };

  return (
    <div className="grid grid-cols-1 gap-y-4 lg:grid-cols-12 lg:gap-x-8 lg:gap-y-3">
      <div className="flex items-baseline justify-between gap-4 text-[20px] text-muted lg:col-span-8 lg:col-start-1 lg:row-start-1">
        <span>
          [kryo@dev projects]$ <span className="text-foreground">ls -l</span>
        </span>
        <span className="whitespace-nowrap">{projects.length} items</span>
      </div>

      <div
        onKeyDown={handleKeyDown}
        className="flex flex-col border border-border-subtle bg-bg-elevated lg:col-span-8 lg:col-start-1 lg:row-start-2"
      >
        <div aria-hidden="true" className="hidden border-b border-border-subtle text-[18px] text-muted md:flex">
          <div className={`grid flex-1 items-center gap-x-4 px-4 py-1.5 ${rowCols}`}>
            <span className="pl-4">#</span>
            <span />
            <span>name</span>
            <span>status</span>
          </div>
          <div className={`${linksCol} ${linksVisibility} items-center px-2 py-1.5`}>links</div>
        </div>
        <ul className="flex flex-col divide-y divide-border-subtle">
          {projects.map((project, i) => {
            const on = i === selected;
            return (
              <li
                key={project.title}
                onMouseMove={() => setSelected(i)}
                onFocus={() => setSelected(i)}
                className={`flex has-[[data-row]:focus-visible]:outline-2 has-[[data-row]:focus-visible]:-outline-offset-4 has-[[data-row]:focus-visible]:outline-foreground ${on ? "bg-mauve/16 shadow-[inset_0_0_0_1px_var(--color-mauve)]" : ""}`}
              >
                <button
                  type="button"
                  data-row=""
                  tabIndex={on ? 0 : -1}
                  aria-current={on ? "true" : undefined}
                  onClick={() => pick(i)}
                  className={`grid min-h-16 min-w-0 flex-1 cursor-pointer items-center gap-x-2.5 px-3 py-2 text-left outline-none md:min-h-20 md:gap-x-4 md:px-4 ${rowCols}`}
                >
                  <span className="hidden items-center gap-2 text-muted md:flex">
                    <span aria-hidden="true" className="w-2 text-white">
                      {on ? ">" : ""}
                    </span>
                    {pad(i + 1)}
                  </span>
                  <span
                    className={`relative block h-[41px] w-18 self-start overflow-hidden border bg-black min-[380px]:h-[45px] min-[380px]:w-20 md:h-[72px] md:w-32 md:self-center ${on ? "border-mauve" : "border-border-subtle"}`}
                  >
                    <Image src={thumb(project.image)} alt="" fill sizes="128px" className="object-cover" />
                  </span>
                  <span className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-x-2 md:contents">
                    <span className="contents min-w-0 md:flex md:flex-col md:gap-1">
                      <span className={`mc-shadow truncate text-[20px] leading-tight min-[380px]:text-[22px] md:text-[24px] ${on ? "text-white" : "text-mauve"}`}>
                        {project.title}
                      </span>
                      <span
                        className={`row-start-2 text-[18px] leading-tight text-muted md:truncate ${statusLabels(project).length > 1 ? "" : "max-md:col-span-2"}`}
                      >
                        {project.tagline}
                      </span>
                    </span>
                    <StatusLabels project={project} />
                  </span>
                </button>
                <div className={`${linksCol} ${linksVisibility} items-center gap-1 pr-6`}>
                  <RowLinks project={project} />
                </div>
              </li>
            );
          })}
        </ul>
        <div className="flex min-h-10 items-center justify-between gap-4 border-t border-border-subtle px-4 py-1.5 text-[20px] text-muted">
          <span className="max-md:hidden">hover or ↑ ↓ to browse · enter to open</span>
          <span className="ml-auto">
            {pad(selected + 1)}/{pad(projects.length)}
          </span>
        </div>
      </div>

      <aside
        ref={previewRef}
        aria-label="Project preview"
        className="flex scroll-mt-4 flex-col self-start border border-border-subtle bg-bg-elevated-2 max-lg:order-first lg:sticky lg:top-6 lg:col-span-4 lg:col-start-9 lg:row-start-2"
      >
        <div className="flex items-center border-b border-border-subtle bg-bg-elevated px-4 py-1.5 text-[18px] text-muted">
          <span className="truncate">preview — {current.title}</span>
        </div>
        <button
          type="button"
          onClick={() => onZoom(current)}
          aria-label={`zoom ${current.title}`}
          style={{ backgroundImage: `url(${thumb(current.image)})` }}
          className="relative block aspect-video w-full cursor-zoom-in border-b border-border-subtle bg-black bg-contain bg-center bg-no-repeat transition hover:brightness-110 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-foreground"
        >
          <Image
            key={current.image}
            src={current.image}
            alt={`${current.title} screenshot`}
            fill
            sizes="(max-width: 1023px) 100vw, 500px"
            loading="eager"
            className="object-contain"
          />
        </button>
        <div className="flex flex-col gap-4 p-4 md:p-6">
          <div className="grid">
            {projects.map((project, i) => (
              <div
                key={project.title}
                aria-hidden={i !== selected}
                className={`col-start-1 row-start-1 flex flex-col gap-4 ${i === selected ? "" : "invisible"}`}
              >
                <h3 className="mc-shadow text-[32px] leading-none text-white">{project.title}</h3>
                <p className="text-[20px] leading-tight">{project.description}</p>
                <div className="flex flex-wrap gap-2">
                  {project.tags.map((tag) => (
                    <span
                      key={tag}
                      className="border border-border-subtle bg-bg-elevated px-2 py-0.5 text-[18px] leading-tight text-muted"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <PreviewButtons project={current} />
        </div>
      </aside>
    </div>
  );
}
