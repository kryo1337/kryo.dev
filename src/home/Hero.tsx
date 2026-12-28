import type { MouseEvent, Ref } from "react";
import { buttonClass } from "@/ui/Button";
import { TerminalCommand, TerminalOutput, useTerminal } from "./HeroTerminal";
import { prefetchWorld } from "./prefetch";

export default function Hero({
  hide,
  onHide,
  onContact,
  onEnter,
}: {
  hide: Ref<HTMLButtonElement>;
  onHide: () => void;
  onContact: () => void;
  onEnter: (event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  const terminal = useTerminal();

  return (
    <header className="relative flex min-h-[92svh] flex-col lg:min-h-[calc(100svh-5rem)]">
      <div className="mx-auto w-full max-w-[1600px] px-4 md:px-8">
        <div className="flex flex-wrap-reverse items-center gap-x-4 pt-2 md:pt-3">
          <TerminalCommand {...terminal} />
          <nav aria-label="Links" className="ml-auto flex flex-wrap justify-end gap-1 max-sm:gap-0 max-sm:[&_.link-tui]:px-1.5">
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
            <button ref={hide} type="button" onClick={onHide} aria-label="hide the page and watch the map" className="link-tui">
              [hide ui]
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
          className="order-first text-center text-[20px] leading-tight text-foreground transition-opacity duration-200 md:text-[22px] [@media(hover:hover)]:opacity-0 peer-hover:opacity-100 peer-focus-visible:opacity-100"
        >
          explore my projects as holograms in a minecraft world
        </p>
      </div>
    </header>
  );
}
