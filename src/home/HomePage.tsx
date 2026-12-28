import { lazy, type MouseEvent, Suspense, useCallback, useEffect, useRef, useState } from "react";
import Hero from "./Hero";
import ProjectBrowser from "./ProjectBrowser";
import Sky, { type SkyHandle } from "./Sky";
import { useMotion } from "./motion";
import { personalProjects, type Project, screenImage } from "@/projects";

const FLOWN_MS = 4000;
const loadLightbox = () => import("@/ui/ImageLightbox");
const ImageLightbox = lazy(loadLightbox);

const plainClick = (event: MouseEvent) => !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);

export default function HomePage() {
  const [lightbox, setLightbox] = useState<{ src: string; alt: string; placeholder: string } | null>(null);
  const [viewed, setViewed] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [contactFlash, setContactFlash] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [wanted, toggleMotion] = useMotion();
  const [halted, setHalted] = useState(false);
  const playing = wanted && !halted;
  const sky = useRef<SkyHandle>(null);
  const hologram = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const restore = ({ persisted }: PageTransitionEvent) => {
      if (!persisted) return;
      setLeaving(false);
      sky.current?.enter();
    };
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);

  useEffect(() => {
    if (!lightbox) return;
    const flown = window.setTimeout(() => setHidden(true), FLOWN_MS);
    return () => {
      window.clearTimeout(flown);
      setHidden(false);
    };
  }, [lightbox]);

  const halt = useCallback(() => setHalted(true), []);

  const zoom = ({ image, title }: Project) => {
    setViewed(true);
    setLightbox({ src: image, alt: title, placeholder: screenImage(image) });
  };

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
    <main className="relative isolate min-h-screen overflow-x-clip text-foreground [--muted:#9d989e] selection:bg-mauve-dim/30">
      <Sky ref={sky} playing={playing && !hidden} hologram={hologram} onHalt={halt} />
      <div inert={leaving} className={`page-text transition-opacity duration-[450ms] ${leaving ? "opacity-0" : ""}`}>
        <Hero
          playing={playing}
          onToggleMotion={() => (halted ? setHalted(false) : toggleMotion())}
          onEnter={enter}
          onContact={() => {
            document
              .getElementById("contact")
              ?.scrollIntoView({ behavior: "smooth" });
            setContactFlash(true);
            window.setTimeout(() => setContactFlash(false), 1600);
          }}
        />

        <section id="projects" aria-label="Projects" onPointerEnter={loadLightbox} onFocus={loadLightbox} className="projects-veil relative">
          <ProjectBrowser
            projects={personalProjects}
            hologram={hologram}
            onAim={(project) => sky.current?.aim(project)}
            onZoom={zoom}
          />
        </section>

        <footer id="contact" className="mx-auto max-w-[1600px] px-4 py-4 text-center text-[20px] md:px-8">
          <p className="text-veil text-veil-small mx-auto w-fit">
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

      {viewed && (
        <Suspense>
          <ImageLightbox image={lightbox} onClose={() => setLightbox(null)} />
        </Suspense>
      )}
    </main>
  );
}
