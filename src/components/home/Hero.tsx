import Image from "next/image";
import Link from "next/link";
import { buttonClass } from "@/components/world/ui/Button";
import { TOOLTIP } from "@/components/world/ui/styles";
import { TerminalCommand, TerminalOutput, useTerminal } from "@/components/home/HeroTerminal";

export default function Hero({ onContact }: { onContact: () => void }) {
  const terminal = useTerminal();

  return (
    <header className="relative isolate overflow-hidden border-b border-border-subtle">
      <Image
        src="/images/background.jpg"
        alt=""
        fill
        sizes="100vw"
        className="-z-20 -scale-x-100 object-cover object-[50%_40%]"
        priority
        quality={75}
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
          <Link
            href="/world"
            aria-describedby="enter-world-tip"
            className="group relative hidden aspect-video border-2 border-black shadow-[0_0_0_2px_#3b3b4a] outline-none hover:shadow-[0_0_0_2px_#fff] focus-visible:shadow-[0_0_0_2px_#fff] max-lg:mx-auto max-lg:mt-8 max-lg:w-full max-lg:max-w-md md:block lg:col-span-4 lg:aspect-auto lg:self-stretch"
          >
            <Image
              src="/images/world-sunset.webp"
              alt="The plaza in kryo's world: project machines, a fountain and a waterfall under a sunset sky"
              width={1280}
              height={720}
              className="block h-full w-full object-cover brightness-[0.8] transition-[filter] duration-150 group-hover:brightness-100 group-focus-visible:brightness-100"
            />
            <span aria-hidden="true" className="glint" />
            <span
              id="enter-world-tip"
              role="tooltip"
              className={`${TOOLTIP} pointer-events-none invisible absolute bottom-16 left-1/2 w-max max-w-[calc(100%-24px)] -translate-x-1/2 px-2 py-1 text-center text-[20px] leading-tight text-white group-hover:visible group-focus-visible:visible`}
            >
              walk around my projects in a minecraft world
            </span>
            <span className={`${buttonClass({ accent: true })} isolate absolute bottom-3 left-1/2 -translate-x-1/2 group-hover:border-white group-focus-visible:border-white`}>
              <span aria-hidden="true" className="glint glint-strong" />
              Enter world
            </span>
          </Link>
        </div>
      </div>
    </header>
  );
}
