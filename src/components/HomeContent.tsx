"use client";

import { useState } from "react";
import ImageLightbox from "@/components/ImageLightbox";
import Hero from "@/components/home/Hero";
import ProjectBrowser from "@/components/home/ProjectBrowser";
import { personalProjects } from "@/lib/data";

export default function HomeContent() {
  const [lightbox, setLightbox] = useState<{ src: string; alt: string } | null>(null);
  const [contactFlash, setContactFlash] = useState(false);

  return (
    <main className="min-h-screen bg-background text-foreground selection:bg-mauve-dim/30 relative">
      <Hero
        onContact={() => {
          document
            .getElementById("contact")
            ?.scrollIntoView({ behavior: "smooth" });
          setContactFlash(true);
          window.setTimeout(() => setContactFlash(false), 1600);
        }}
      />

      <section id="projects" aria-label="Projects" className="mx-auto max-w-[1600px] px-4 pt-10 pb-20 md:px-8">
        <ProjectBrowser
          projects={personalProjects}
          onZoom={(project) => setLightbox({ src: project.image, alt: project.title })}
        />
      </section>

      <footer id="contact" className="border-t border-border-subtle">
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
