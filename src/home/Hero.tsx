import type { MouseEvent } from "react";
import { buttonClass } from "@/ui/Button";
import { TerminalCommand, TerminalOutput, useTerminal } from "./HeroTerminal";
import { prefetchWorld } from "./prefetch";

export default function Hero({
  playing,
  onToggleMotion,
  onContact,
  onEnter,
}: {
  playing: boolean;
  onToggleMotion: () => void;
  onContact: () => void;
  onEnter: (event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  const terminal = useTerminal();

  return (
    <header className="hero-veil relative flex min-h-[92svh] flex-col lg:min-h-[calc(100svh-5rem)]">
      <div className="mx-auto w-full max-w-[1600px] px-4 md:px-8">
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
            <button
              type="button"
              onClick={onToggleMotion}
              aria-label={`${playing ? "pause" : "play"} the background motion`}
              className="link-tui"
            >
              [{playing ? "pause" : "play"}]
            </button>
          </nav>
        </div>
        <div className="pt-3">
          <TerminalOutput {...terminal} />
        </div>
      </div>
      <div className="relative z-10 mt-auto flex flex-col items-center gap-5 px-4 pt-10 pb-[7svh]">
        <a
          href="/world"
          aria-describedby="enter-world-tip"
          onClick={onEnter}
          onPointerEnter={prefetchWorld}
          onPointerDown={prefetchWorld}
          onFocus={prefetchWorld}
          className={`${buttonClass({ accent: true, size: "xl" })} peer`}
        >
          Enter world
        </a>
        <p
          id="enter-world-tip"
          className="text-veil text-veil-small order-first text-center text-[20px] leading-tight text-foreground transition-opacity duration-200 md:text-[22px] [@media(hover:hover)]:opacity-0 peer-hover:opacity-100 peer-focus-visible:opacity-100"
        >
          explore my projects as holograms in a minecraft world
        </p>
      </div>
    </header>
  );
}
