import { type MouseEvent, useCallback, useEffect, useRef, useState } from "react";
import Hero from "./Hero";
import ProjectBrowser from "./ProjectBrowser";
import Sky, { type SkyHandle } from "./Sky";
import { useMotion } from "./motion";
import { prefetchWorldWhenIdle } from "./prefetch";
import HologramZoom, { type Zoomed } from "@/ui/HologramZoom";
import { personalProjects, type Project, screenImage } from "@/projects";

const STUCK_MS = 10000;

const plainClick = (event: MouseEvent) => !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);

export default function HomePage() {
  const [zoomed, setZoomed] = useState<Zoomed | null>(null);
  const zooming = useRef(false);
  const [contactFlash, setContactFlash] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [bare, setBare] = useState(false);
  const wanted = useMotion();
  const [halted, setHalted] = useState(false);
  const sky = useRef<SkyHandle>(null);
  const hologram = useRef<HTMLButtonElement>(null);
  const hide = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!leaving) return;
    const restore = () => {
      setLeaving(false);
      sky.current?.enter();
    };
    const back = ({ persisted }: PageTransitionEvent) => persisted && restore();
    const stuck = window.setTimeout(restore, STUCK_MS);
    window.addEventListener("pageshow", back);
    return () => {
      window.clearTimeout(stuck);
      window.removeEventListener("pageshow", back);
    };
  }, [leaving]);

  const show = useCallback(() => {
    setBare(false);
    window.requestAnimationFrame(() => hide.current?.focus({ preventScroll: true }));
  }, []);

  useEffect(() => {
    if (!bare) return;
    const escape = (event: KeyboardEvent) => event.key === "Escape" && show();
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [bare, show]);

  const halt = useCallback(() => setHalted(true), []);

  const zoom = ({ image, title }: Project) => {
    zooming.current = true;
    setZoomed({ src: image, alt: `${title} screenshot`, placeholder: screenImage(image), from: () => hologram.current! });
  };

  const unzoom = useCallback(() => setZoomed(null), []);

  useEffect(() => {
    if (!zoomed) return;
    const picture = hologram.current;
    return () => {
      picture?.focus({ preventScroll: true });
      zooming.current = false;
    };
  }, [zoomed]);

  const enter = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!plainClick(event)) return;
    const { href } = event.currentTarget;
    const length = sky.current?.leave() ?? 0;
    if (!length) return;
    event.preventDefault();
    setLeaving(true);
    window.setTimeout(() => window.location.assign(href), length);
  };

  return (
    <main
      className={`relative isolate min-h-screen overflow-x-clip text-foreground [--muted:#9d989e] selection:bg-mauve-dim/30 ${bare ? "touch-none" : ""}`}
    >
      <Sky ref={sky} playing={wanted && !halted} bare={bare} dimmed={zoomed !== null} hologram={hologram} onHalt={halt} onLoaded={prefetchWorldWhenIdle} />
      <div inert={leaving || bare || zoomed !== null} className={`page-text transition-opacity duration-300 ${leaving || bare ? "opacity-0" : ""}`}>
        <Hero
          hide={hide}
          onHide={() => {
            sky.current?.aim(null);
            setBare(true);
          }}
          onEnter={enter}
          onContact={() => {
            document
              .getElementById("contact")
              ?.scrollIntoView({ behavior: "smooth" });
            setContactFlash(true);
            window.setTimeout(() => setContactFlash(false), 1600);
          }}
        />

        <section id="projects" aria-label="Projects" className="relative">
          <ProjectBrowser
            projects={personalProjects}
            hologram={hologram}
            arrival={(project) => sky.current?.arrival(project) ?? null}
            pinned={zooming}
            onAim={(project) => sky.current?.aim(project)}
            onZoom={zoom}
          />
        </section>

        <footer id="contact" className="mx-auto max-w-[1600px] px-4 py-4 text-center text-[20px] md:px-8">
          <p className="mx-auto w-fit">
            &copy; kryo.dev ·{" "}
            <a
              href="mailto:contact@kryo.dev"
              className={`inline-flex min-h-11 items-center px-1 transition-colors duration-300 hover:text-mauve ${contactFlash ? "bg-mauve text-background" : ""}`}
            >
              contact@kryo.dev
            </a>
          </p>
        </footer>
      </div>

      {bare && !leaving && (
        <div className="page-text fixed inset-x-0 top-0 mx-auto flex max-w-[1600px] justify-end px-4 pt-2 md:px-8 md:pt-3">
          <button type="button" autoFocus onClick={show} className="link-tui">
            [show ui]
          </button>
          <p className="hint-out pointer-events-none fixed inset-x-0 bottom-8 px-6 text-center text-[20px] leading-tight text-balance">
            <span className="bg-background box-decoration-clone px-2 pointer-coarse:hidden">click the map, hold to charge a bigger wave, or drag to spin it</span>
            <span className="hidden bg-background box-decoration-clone px-2 pointer-coarse:inline">tap the map, hold to charge a bigger wave, or swipe to spin it</span>
          </p>
        </div>
      )}

      {zoomed && <HologramZoom zoomed={zoomed} onClose={unzoom} />}
    </main>
  );
}
