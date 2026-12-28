import { useState } from "react";
import ImageLightbox from "@/ui/ImageLightbox";
import Hero from "./Hero";
import ProjectBrowser from "./ProjectBrowser";
import Sky from "./Sky";
import { useMotion } from "./motion";
import { personalProjects } from "@/projects";

export default function HomePage() {
  const [lightbox, setLightbox] = useState<{ src: string; alt: string } | null>(null);
  const [contactFlash, setContactFlash] = useState(false);
  const [playing, toggleMotion] = useMotion();

  return (
    <main className="relative isolate min-h-screen text-foreground selection:bg-mauve-dim/30">
      <Sky playing={playing} />
      <Hero
        playing={playing}
        onToggleMotion={toggleMotion}
        onContact={() => {
          document
            .getElementById("contact")
            ?.scrollIntoView({ behavior: "smooth" });
          setContactFlash(true);
          window.setTimeout(() => setContactFlash(false), 1600);
        }}
      />

      <section id="projects" aria-label="Projects" className="soft-veil">
        <div className="mx-auto max-w-[1600px] px-4 pt-10 pb-20 md:px-8">
          <ProjectBrowser
            projects={personalProjects}
            onZoom={(project) => setLightbox({ src: project.image, alt: project.title })}
          />
        </div>
      </section>

      <footer id="contact" className="bg-[rgb(8_6_7/0.72)]">
        <div className="mx-auto max-w-[1600px] px-4 py-6 text-center text-[14px] md:px-8">
          <p>
            &copy; kryo.dev ·{" "}
            <a
              href="mailto:contact@kryo.dev"
              className={`transition-colors duration-300 hover:text-mauve ${contactFlash ? "bg-mauve text-background" : ""}`}
            >
              contact@kryo.dev
            </a>
          </p>
        </div>
      </footer>

      <ImageLightbox image={lightbox} onClose={() => setLightbox(null)} />
    </main>
  );
}
