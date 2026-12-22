"use client";

import Image from "next/image";
import { type CSSProperties, type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react";

const KEY_MS = [60, 105, 50, 85, 130, 55, 75, 45, 110, 65];
const WORD_MS = 120;
const START_MS = 500;
const RESUME_MS = 1500;
const ENTER_MS = 320;
const LINE_MS = 70;
const LOOP_MEDIA = "(min-width: 768px) and (prefers-reduced-motion: no-preference)";

const SCREENS = [
  { command: "whoami", lines: 8, hold: 3000 },
  { command: "fastfetch", lines: 10, hold: 3000 },
  { command: "cat trophies-valorant.txt", lines: 6, hold: 3000 },
] as const;

function keyTimes(text: string) {
  const times: number[] = [];
  let at = 0;
  for (let i = 0; i < text.length; i++) {
    at += KEY_MS[(text.charCodeAt(i) + i * 3) % KEY_MS.length] + (/[ -]/.test(text[i - 1] ?? "") ? WORD_MS : 0);
    times.push(at);
  }
  return times;
}

const typedMs = (text: string) => keyTimes(text)[text.length - 1];

function typingEase(text: string) {
  const total = typedMs(text);
  const stops = keyTimes(text).map((time, i) => {
    const at = `${((time / total) * 100).toFixed(2)}%`;
    return `${(i / text.length).toFixed(4)} ${at}, ${((i + 1) / text.length).toFixed(4)} ${at}`;
  });
  return `linear(0 0%, ${stops.join(", ")})`;
}

const CLEAR_MS = typedMs("clear") + 600;

const FIRST_JOB = { year: 2023, month: 5 };

function uptime(now: Date) {
  const months = (now.getFullYear() - FIRST_JOB.year) * 12 + now.getMonth() + 1 - FIRST_JOB.month;
  return `${Math.floor(months / 12)} y ${months % 12} m`;
}

const FETCH = [
  ["name", "Jakub Ostrowski"],
  ["degree", "MSc + BEng, computer science"],
  ["main", ".net, blazor"],
  ["backend", "rust, go, zig, c++, postgres"],
  ["frontend", "ts, react, three.js, webgpu"],
  ["infra", "docker, github actions, azure"],
  ["uptime", uptime(new Date())],
  ["locale", "pl_PL (native), en_US (C1)"],
];

const TROPHIES = [
  ["1st", "streamers league summer edition", 2023],
  ["1st", "red bull campus clutch poland", 2023],
  ["3rd-4th", "challengers north//east kickoff", 2026],
  ["5th-8th", "coinbase one shot 1v1 finals, new york", 2026],
  ["7th-8th", "challengers north//east stage 3", 2025],
  ["9th-16th", "red bull campus clutch world finals, istanbul", 2023],
] as const;

type Terminal = { run: number; clearing: boolean };
type LiveTerminal = Terminal & { onHold: (held: boolean) => void };
type Command = (typeof SCREENS)[number]["command"];

const FIRST: Terminal = { run: 0, clearing: false };
const screenOf = (run: number) => SCREENS[run % SCREENS.length];
const outputAt = (command: Command, line: number) => START_MS + typedMs(command) + ENTER_MS + line * LINE_MS;
const delay = (ms: number) => ({ "--delay": `${ms}ms` }) as CSSProperties;

export function useTerminal(): LiveTerminal {
  const [terminal, setTerminal] = useState(FIRST);
  const [held, setHeld] = useState(false);
  const shownAt = useRef(0);
  const { run, clearing } = terminal;

  useEffect(() => {
    shownAt.current = performance.now();
  }, [run]);

  useEffect(() => {
    const media = window.matchMedia(LOOP_MEDIA);
    const { command, lines, hold } = screenOf(run);
    let timer = 0;
    const update = () => {
      window.clearTimeout(timer);
      if (!media.matches) {
        setTerminal((current) => (current.run || current.clearing ? FIRST : current));
        return;
      }
      if (clearing) {
        timer = window.setTimeout(() => setTerminal({ run: run + 1, clearing: false }), CLEAR_MS);
      } else if (!held) {
        const left = outputAt(command, lines) + hold - (performance.now() - shownAt.current);
        timer = window.setTimeout(() => setTerminal({ run, clearing: true }), Math.max(RESUME_MS, left));
      }
    };
    update();
    media.addEventListener("change", update);
    return () => {
      window.clearTimeout(timer);
      media.removeEventListener("change", update);
    };
  }, [run, clearing, held]);

  return { ...terminal, onHold: setHeld };
}

function Typed({ text, at }: { text: string; at: number }) {
  return (
    <span
      className="term-type text-foreground"
      style={{ ...delay(at), "--chars": text.length, "--type": `${typedMs(text)}ms`, "--ease": typingEase(text) } as CSSProperties}
    >
      {text}
    </span>
  );
}

const CURSOR = "inline-block h-[0.85em] w-[0.45em] bg-foreground";

export function TerminalCommand({ run }: Terminal) {
  const { command } = screenOf(run);
  return (
    <p key={run} className="whitespace-pre text-[20px] text-muted">
      [kryo@dev ~]$ <Typed text={command} at={START_MS} />
      <span aria-hidden="true" className={`term-until ${CURSOR} align-middle`} style={delay(outputAt(command, 0))} />
    </p>
  );
}

function Line({ command, line, className, children }: { command: Command; line: number; className?: string; children: ReactNode }) {
  return (
    <div className={`term-print ${className ?? ""}`} style={delay(outputAt(command, line))}>
      {children}
    </div>
  );
}

function Whoami() {
  return (
    <>
      <h1
        className="term-print font-minecraft text-5xl leading-none text-mauve mc-shadow-lg md:text-7xl"
        style={delay(outputAt("whoami", 0))}
      >
        kryo
      </h1>
      <p
        className="term-print mt-5 text-[26px] leading-tight text-foreground mc-shadow md:text-[32px]"
        style={delay(outputAt("whoami", 4))}
      >
        full-stack developer,
      </p>
      <p
        className="term-print text-[26px] leading-tight text-foreground mc-shadow md:text-[32px]"
        style={delay(outputAt("whoami", 6))}
      >
        competitive gamer
        <span aria-hidden="true" className={`cursor-blink ml-1.5 align-middle md:hidden ${CURSOR}`} />
      </p>
    </>
  );
}

function Fastfetch() {
  return (
    <div className="flex items-center gap-6 whitespace-nowrap xl:gap-8 text-[24px] leading-[26px] text-muted">
      <Line command="fastfetch" line={0} className="shrink-0 border-2 border-black shadow-[0_0_0_2px_#3b3b4a]">
        <Image src="/images/kryo.webp" alt="" width={256} height={256} loading="eager" className="block" />
      </Line>
      <div>
        <Line command="fastfetch" line={0} className="text-foreground">
          kryo@dev
        </Line>
        <Line command="fastfetch" line={1}>--------</Line>
        {FETCH.map(([key, value], i) => (
          <Line key={key} command="fastfetch" line={i + 2}>
            {key}: <span className="text-foreground">{value}</span>
          </Line>
        ))}
      </div>
    </div>
  );
}

function Trophies() {
  return (
    <div className="text-[24px] leading-tight text-muted">
      {TROPHIES.map(([place, event, year], i) => (
        <Line key={event} command="cat trophies-valorant.txt" line={i} className="grid grid-cols-[10ch_47ch_auto]">
          <span>{place}</span>
          <span className="text-foreground">{event}</span>
          <span>{year}</span>
        </Line>
      ))}
    </div>
  );
}

export function TerminalOutput({ run, clearing, onHold }: LiveTerminal) {
  const { command, lines } = screenOf(run);
  const hold = (event: PointerEvent) => event.pointerType === "mouse" && onHold(true);
  return (
    <div className="flex flex-col items-start md:min-h-[306px]">
      <div onPointerEnter={hold} onPointerMove={hold} onPointerLeave={() => onHold(false)}>
        <div key={run}>
          {command === "whoami" ? (
            <Whoami />
          ) : (
            <>
              <h1 className="sr-only">kryo</h1>
              <div aria-hidden="true">{command === "fastfetch" ? <Fastfetch /> : <Trophies />}</div>
            </>
          )}
        </div>
      </div>
      <p
        key={`prompt-${run}`}
        aria-hidden="true"
        className="term-print mt-4 hidden whitespace-pre text-[20px] text-muted md:block"
        style={delay(outputAt(command, lines))}
      >
        [kryo@dev ~]$ {clearing && <Typed text="clear" at={0} />}
        <span className={`cursor-blink align-middle ${CURSOR}`} />
      </p>
    </div>
  );
}
