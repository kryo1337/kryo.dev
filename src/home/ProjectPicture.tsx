import { useEffect, useRef, useState } from "react";
import { type Project, screenImage, thumbImage } from "@/projects";
import { createChunkPicture } from "./chunkPicture";

const FREE_MS = 700;
const SHORTEST_MS = 550;
const LONGEST_MS = 3400;
const THERE = 0.86;

export default function ProjectPicture({
  project,
  arrival,
}: {
  project: Project;
  arrival: () => number | null;
}) {
  const [built, setBuilt] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const photo = useRef<HTMLImageElement>(null);
  const flown = useRef(arrival);

  useEffect(() => {
    if (built) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const frame = requestAnimationFrame(() => setBuilt(true));
      return () => cancelAnimationFrame(frame);
    }
    const draw = createChunkPicture(canvas.current!, thumbImage(project.image), photo.current!);
    const start = performance.now();
    let progress = 0;
    let frame = requestAnimationFrame(function step(now) {
      const since = now - start;
      const there = flown.current();
      const wanted = there === null ? since / FREE_MS : Math.max(there / THERE, since / LONGEST_MS);
      progress = Math.min(1, Math.max(progress, Math.min(wanted, since / SHORTEST_MS)));
      draw(progress);
      if (progress < 1) frame = requestAnimationFrame(step);
      else setBuilt(true);
    });
    return () => cancelAnimationFrame(frame);
  }, [built, project]);

  return (
    <>
      {built && <span className="hologram-frame hologram-frame-in" />}
      <img
        ref={photo}
        src={project.image}
        srcSet={`${screenImage(project.image)} 960w, ${project.image} 1920w`}
        sizes="(min-width: 64rem) min(640px, 43vw), (min-width: 40rem) 640px, 240px"
        loading="lazy"
        alt={`${project.title} screenshot`}
        decoding="async"
        style={{ backgroundImage: `url(${thumbImage(project.image)})` }}
        className={`absolute inset-0 size-full bg-[#090608] bg-contain bg-center bg-no-repeat object-contain text-transparent ${built ? "" : "opacity-0"}`}
      />
      {!built && <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 size-full" />}
    </>
  );
}
