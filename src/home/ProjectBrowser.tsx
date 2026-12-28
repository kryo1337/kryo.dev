import { type FocusEvent, type KeyboardEvent, type PointerEvent, type RefObject, useEffect, useRef, useState } from "react";
import { Button, LinkButton } from "@/ui/Button";
import { statusLabels } from "@/ui/status";
import { Project, screenImage, thumbImage } from "@/projects";

const pad = (n: number) => String(n).padStart(2, "0");

function StatusLabels({ project }: { project: Project }) {
  return (
    <span className="flex flex-col items-end self-center text-[16px] leading-tight min-[380px]:text-[18px] md:text-[20px]">
      {statusLabels(project).map(({ label, grey }) => (
        <span key={label} style={{ color: grey }} className="whitespace-nowrap">
          [{label}]
        </span>
      ))}
    </span>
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
  hologram,
  onAim,
  onZoom,
}: {
  projects: Project[];
  hologram: RefObject<HTMLButtonElement | null>;
  onAim: (project: number | null) => void;
  onZoom: (project: Project) => void;
}) {
  const [selected, setSelected] = useState(0);
  const previewRef = useRef<HTMLElement>(null);
  const release = useRef(() => {});
  const current = projects[selected];

  useEffect(() => {
    release.current = () => onAim(null);
  });

  useEffect(() => {
    const gone = new IntersectionObserver(([{ isIntersecting }]) => !isIntersecting && release.current());
    gone.observe(hologram.current!);
    return () => gone.disconnect();
  }, [hologram]);

  const choose = (index: number) => {
    setSelected(index);
    onAim(index);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const rows = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("button[data-row]")];
    const index = rows.indexOf(e.target as HTMLButtonElement);
    if (index < 0) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = (index + (e.key === "ArrowDown" ? 1 : -1) + projects.length) % projects.length;
      choose(next);
      rows[next].focus({ preventScroll: true });
      rows[next].scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter" && projects[index].link) {
      e.preventDefault();
      window.open(projects[index].link, "_blank", "noopener,noreferrer");
    }
  };

  const pick = (index: number) => {
    choose(index);
    if (!window.matchMedia("(max-width: 1023px)").matches) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    previewRef.current?.scrollIntoView({ block: "start", behavior: still ? "auto" : "smooth" });
  };

  const leave = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && !e.currentTarget.contains(document.activeElement)) onAim(null);
  };

  const blur = (e: FocusEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget) && !e.currentTarget.matches(":hover")) onAim(null);
  };

  return (
    <div
      onPointerLeave={leave}
      onBlur={blur}
      className="mx-auto grid max-w-[1600px] grid-cols-1 gap-y-6 px-4 pt-10 pb-16 md:px-8 lg:grid-cols-2 lg:gap-x-16 lg:gap-y-4"
    >
      <div className="flex items-baseline justify-between gap-4 text-[20px] text-muted lg:col-start-1 lg:row-start-1">
        <span>
          <span className="text-mauve">[kryo@dev projects]$</span> <span className="text-foreground">ls -l</span>
        </span>
        <span className="whitespace-nowrap">{projects.length} items</span>
      </div>

      <div onKeyDown={handleKeyDown} className="list-veil flex flex-col max-lg:relative max-lg:-mx-4 max-lg:px-4 md:max-lg:-mx-8 md:max-lg:px-8 lg:col-start-1 lg:row-start-2">
        <ul className="flex flex-col gap-1">
          {projects.map((project, i) => {
            const on = i === selected;
            return (
              <li
                key={project.title}
                onMouseMove={() => choose(i)}
                onFocus={() => choose(i)}
                className={`project-row -mx-4 has-[[data-row]:focus-visible]:outline-2 has-[[data-row]:focus-visible]:-outline-offset-4 has-[[data-row]:focus-visible]:outline-foreground ${on ? "project-row-on" : ""}`}
              >
                <button
                  type="button"
                  data-row=""
                  tabIndex={on ? 0 : -1}
                  aria-current={on ? "true" : undefined}
                  onClick={() => pick(i)}
                  className="grid min-h-16 w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-2 text-left outline-none md:min-h-[88px] md:grid-cols-[48px_128px_minmax(0,1fr)_auto] md:gap-x-5 lg:max-xl:grid-cols-[48px_96px_minmax(0,1fr)_auto] lg:max-xl:gap-x-3"
                >
                  <span className="hidden items-center gap-2 text-[20px] text-muted md:flex">
                    <span aria-hidden="true" className="w-2 text-white">
                      {on ? ">" : ""}
                    </span>
                    {pad(i + 1)}
                  </span>
                  <span className="relative block h-[41px] w-18 overflow-hidden bg-black min-[380px]:h-[45px] min-[380px]:w-20 md:h-[72px] md:w-32 lg:max-xl:h-[54px] lg:max-xl:w-24">
                    <img
                      loading="lazy"
                      decoding="async"
                      src={thumbImage(project.image)}
                      alt=""
                      className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-200 ${on ? "" : "opacity-75"}`}
                    />
                  </span>
                  <span className="flex min-w-0 flex-col md:gap-1">
                    <span className={`truncate text-[20px] leading-tight min-[380px]:text-[22px] md:text-[24px] ${on ? "text-white" : "text-mauve"}`}>
                      {project.title}
                    </span>
                    <span className="text-[18px] leading-tight text-muted">{project.tagline}</span>
                  </span>
                  <StatusLabels project={project} />
                </button>
              </li>
            );
          })}
        </ul>
        <div className="flex min-h-10 items-center justify-between gap-4 py-3 text-[20px] text-muted">
          <span className="max-md:hidden pointer-coarse:hidden">hover or ↑ ↓ to browse · enter to open</span>
          <span className="ml-auto">
            {pad(selected + 1)}/{pad(projects.length)}
          </span>
        </div>
      </div>

      <aside
        ref={previewRef}
        aria-label="Project preview"
        className="flex scroll-mt-4 flex-col items-center self-start max-lg:order-first lg:sticky lg:top-8 lg:col-start-2 lg:row-start-2"
      >
        <button
          ref={hologram}
          type="button"
          onClick={() => onZoom(current)}
          aria-label={`zoom ${current.title}`}
          className="hologram relative block aspect-video w-full max-w-[min(640px,80svh)] cursor-zoom-in focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-foreground lg:w-[86%]"
        >
          <img
            key={current.image}
            loading="lazy"
            src={current.image}
            srcSet={`${screenImage(current.image)} 960w, ${current.image} 1920w`}
            sizes="(min-width: 64rem) min(640px, 43vw), min(640px, 95vw)"
            alt={`${current.title} screenshot`}
            decoding="async"
            style={{ backgroundImage: `url(${thumbImage(current.image)})` }}
            className="hologram-picture absolute inset-0 h-full w-full bg-contain bg-center bg-no-repeat object-contain text-transparent"
          />
        </button>
        <div className="text-veil mt-[clamp(120px,21svh,220px)] flex w-full flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-[32px] leading-none text-white">{current.title}</h3>
            <PreviewButtons project={current} />
          </div>
          <div className="grid">
            {projects.map((project, i) => (
              <div key={project.title} className={`flex flex-col gap-3 [grid-area:1/1] ${i === selected ? "" : "invisible"}`}>
                <p className="text-[20px] leading-tight">{project.description}</p>
                <p className="text-[18px] leading-tight text-muted">{project.tags.join(" · ")}</p>
              </div>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}
