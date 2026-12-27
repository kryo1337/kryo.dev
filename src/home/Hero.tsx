import { useSyncExternalStore } from "react";
import { buttonClass } from "@/ui/Button";
import { TOOLTIP } from "@/ui/styles";
import { TerminalCommand, TerminalOutput, useTerminal } from "./HeroTerminal";

const DUNES = [1920, 2560, 3840].map((width) => `/images/world-dunes-${width}.avif ${width}w`).join(", ");
const SCENES = [
  {
    name: "hall",
    alt: "Low sun through a patterned window in a giant sandstone hall of kryo's desert world, with a project hologram at the far end",
  },
  { name: "steps", alt: "" },
  { name: "pool", alt: "" },
];

function sceneClass(index: number, run: number) {
  if (index === run % SCENES.length) return run ? "scene-in z-10" : "";
  return index === (run - 1) % SCENES.length ? "" : "invisible";
}

function onLoad(notify: () => void) {
  window.addEventListener("load", notify);
  return () => window.removeEventListener("load", notify);
}

const isLoaded = () => document.readyState === "complete";

export default function Hero({ onContact }: { onContact: () => void }) {
  const terminal = useTerminal();
  const { run } = terminal;
  const glintDelay = { animationDelay: run ? "0s" : "1.5s" };
  const loaded = useSyncExternalStore(onLoad, isLoaded, () => false);

  return (
    <header className="relative isolate overflow-hidden border-b border-border-subtle bg-[#2b1408] [--muted:#c2ab99]">
      <img
        src="/images/world-dunes-1920.avif"
        srcSet={DUNES}
        sizes="100vw"
        alt=""
        fetchPriority="high"
        decoding="async"
        className="absolute inset-0 -z-20 h-full w-full object-cover object-[45%_36%] lg:object-[50%_-13.3vw]"
      />
      <div aria-hidden="true" className="hero-overlay absolute inset-0 -z-10" />
      <div className="mx-auto max-w-[1600px] px-4 md:px-8">
        <div className="flex flex-wrap-reverse items-center gap-x-4 pt-2 md:pt-3">
          <TerminalCommand {...terminal} />
          <nav aria-label="Links" className="ml-auto flex flex-wrap justify-end gap-1">
            <a href="https://x.com/kryoxd" target="_blank" rel="noopener noreferrer" className="link-tui">
              [x]
            </a>
            <a href="https://github.com/kryo1337" target="_blank" rel="noopener noreferrer" className="link-tui">
              [github]
            </a>
            <a
              href="https://www.youtube.com/channel/UCaamKqTrsqzxivu2GhFRGUg?sub_confirmation=1"
              target="_blank"
              rel="noopener noreferrer"
              className="link-tui"
            >
              [yt]
            </a>
            <button type="button" onClick={onContact} className="link-tui">
              [contact]
            </button>
          </nav>
        </div>
        <div className="grid items-start pt-3 pb-10 md:pb-14 lg:grid-cols-12 lg:gap-x-8">
          <div className="lg:col-span-8">
            <TerminalOutput {...terminal} />
          </div>
          <a
            href="/world"
            aria-describedby="enter-world-tip"
            className="group relative block aspect-video border-2 border-black shadow-[0_0_0_2px_#3b3b4a] outline-none hover:shadow-[0_0_0_2px_#fff] focus-visible:shadow-[0_0_0_2px_#fff] max-lg:mx-auto max-lg:mt-8 max-lg:w-full max-lg:max-w-md lg:col-span-4 lg:aspect-auto lg:self-stretch"
          >
            <span className="relative block h-full w-full overflow-hidden brightness-[0.8] transition-[filter] duration-150 group-hover:brightness-100 group-focus-visible:brightness-100">
              {SCENES.map(({ name, alt }, i) => (
                <img
                  key={name}
                  decoding="async"
                  src={i === 0 || loaded ? `/images/world-${name}.avif` : undefined}
                  alt={alt}
                  width={1280}
                  height={720}
                  className={`block h-full w-full object-cover ${i ? "absolute inset-0" : "relative"} ${sceneClass(i, run)}`}
                />
              ))}
            </span>
            <span key={run} aria-hidden="true" className="glint" style={glintDelay} />
            <span
              id="enter-world-tip"
              role="tooltip"
              className={`${TOOLTIP} pointer-events-none invisible absolute bottom-16 left-1/2 w-max max-w-[calc(100%-24px)] -translate-x-1/2 px-2 py-1 text-center text-[20px] leading-tight text-white group-hover:visible group-focus-visible:visible`}
            >
              explore my projects as holograms in a minecraft world
            </span>
            <span className={`${buttonClass({ accent: true })} isolate absolute bottom-3 left-1/2 -translate-x-1/2 group-hover:border-white group-focus-visible:border-white`}>
              <span key={run} aria-hidden="true" className="glint glint-strong" style={glintDelay} />
              Enter world
            </span>
          </a>
        </div>
      </div>
    </header>
  );
}
