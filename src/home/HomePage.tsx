import { type MouseEvent, useCallback, useEffect, useRef, useState } from "react";
import ImageLightbox from "@/ui/ImageLightbox";
import Hero from "./Hero";
import ProjectBrowser from "./ProjectBrowser";
import Sky, { type SkyHandle } from "./Sky";
import { useMotion } from "./motion";
import { personalProjects } from "@/projects";

const plainClick = (event: MouseEvent) => !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);

export default function HomePage() {
  const [lightbox, setLightbox] = useState<{ src: string; alt: string } | null>(null);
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

  const halt = useCallback(() => setHalted(true), []);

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
      <Sky ref={sky} playing={playing} hologram={hologram} onHalt={halt} />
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

        <section id="projects" aria-label="Projects" className="projects-veil relative">
          <ProjectBrowser
            projects={personalProjects}
            hologram={hologram}
            onAim={(project) => sky.current?.aim(project)}
            onZoom={(project) => setLightbox({ src: project.image, alt: project.title })}
          />
        </section>

        <footer id="contact" className="mx-auto max-w-[1600px] px-4 py-6 text-center text-[16px] md:px-8">
          <p className="text-veil text-veil-small mx-auto w-fit">
            &copy; kryo.dev ·{" "}
            <a
              href="mailto:contact@kryo.dev"
              className={`transition-colors duration-300 hover:text-mauve ${contactFlash ? "bg-mauve text-background" : ""}`}
            >
              contact@kryo.dev
            </a>
          </p>
        </footer>
      </div>

      <ImageLightbox image={lightbox} onClose={() => setLightbox(null)} />
    </main>
  );
}
