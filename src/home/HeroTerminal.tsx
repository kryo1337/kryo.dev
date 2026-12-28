import { type CSSProperties, type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react";

const KEY_MS = [30, 52, 25, 42, 65, 28, 38, 22, 55, 32];
const WORD_MS = 60;
const START_MS = 500;
const RESUME_MS = 1500;
const ENTER_MS = 320;
const LINE_MS = 70;
const LOOP_MEDIA = "(prefers-reduced-motion: no-preference)";

const SCREENS = [
  { command: "whoami", lines: 8, hold: 2500 },
  { command: "fastfetch", lines: 10, hold: 2500 },
  { command: "cat trophies-valorant.txt", lines: 6, hold: 2500 },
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
  ["backend", "rust, go, c, c++, postgres"],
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
const PROMPT_SIZE = "text-[length:min(20px,5.6vw)]";

function Prompt() {
  return <span className="text-mauve">[kryo@dev ~]$</span>;
}

export function TerminalCommand({ run }: Terminal) {
  const { command } = screenOf(run);
  return (
    <p key={run} className={`whitespace-pre text-muted max-md:w-full ${PROMPT_SIZE}`}>
      <Prompt /> <Typed text={command} at={START_MS} />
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
        className="term-print font-minecraft text-[64px] leading-none text-mauve mc-shadow-lg md:text-7xl"
        style={delay(outputAt("whoami", 0))}
      >
        kryo
      </h1>
      <p
        className="term-print mt-5 text-[length:min(32px,9vw)] leading-tight text-foreground mc-shadow"
        style={delay(outputAt("whoami", 4))}
      >
        full-stack developer,
      </p>
      <p
        className="term-print text-[length:min(32px,9vw)] leading-tight text-foreground mc-shadow"
        style={delay(outputAt("whoami", 6))}
      >
        competitive gamer
      </p>
    </>
  );
}

function Fastfetch() {
  return (
    <div className="items-center gap-6 whitespace-nowrap text-[length:min(24px,6vw)] leading-[26px] text-muted md:flex xl:gap-8">
      <Line
        command="fastfetch"
        line={0}
        className="shrink-0 max-md:float-left max-md:mt-0.5 max-md:mr-4"
      >
        <img src="/images/kryo.webp" alt="" width={256} height={256} decoding="async" className="block grayscale transition-[filter] duration-300 hover:grayscale-0 max-md:size-20" />
      </Line>
      <div>
        <Line command="fastfetch" line={0} className="text-foreground">
          kryo@dev
        </Line>
        <Line command="fastfetch" line={1}>--------</Line>
        {FETCH.map(([key, value], i) => (
          <Line key={key} command="fastfetch" line={i + 2} className={i === 1 ? "max-md:clear-left max-md:pt-2" : undefined}>
            {key}: <span className="text-foreground">{value}</span>
          </Line>
        ))}
      </div>
    </div>
  );
}

function Trophies() {
  return (
    <div className="flex flex-col gap-1.5 text-[length:min(20px,5vw)] leading-6 text-muted md:gap-0 md:text-[24px] md:leading-tight">
      {TROPHIES.map(([place, event, year], i) => (
        <Line key={event} command="cat trophies-valorant.txt" line={i} className="grid grid-cols-[9ch_minmax(0,1fr)_5ch] md:grid-cols-[10ch_47ch_auto]">
          <span>{place}</span>
          <span className="text-foreground">{event}</span>
          <span className="max-md:text-right">{year}</span>
        </Line>
      ))}
    </div>
  );
}

export function TerminalOutput({ run, clearing, onHold }: LiveTerminal) {
  const { command, lines } = screenOf(run);
  const hold = (event: PointerEvent) => event.pointerType === "mouse" && onHold(true);
  return (
    <div className="flex flex-col items-start min-h-[322px] md:min-h-[306px]">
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
        className={`term-print mt-4 whitespace-pre text-muted ${PROMPT_SIZE}`}
        style={delay(outputAt(command, lines))}
      >
        <Prompt /> {clearing && <Typed text="clear" at={0} />}
        <span className={`cursor-blink align-middle ${CURSOR}`} />
      </p>
    </div>
  );
}
