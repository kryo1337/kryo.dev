import { type PointerEvent, type ReactNode, useEffect, useRef, useSyncExternalStore } from 'react';
import { turnCamera } from '../player/camera';
import { clearInput, moveStick, pressJump, pressRestart, pressTap, releaseStick, setHeld, useFlying, useHeld } from '../player/controls';
import { getRunView, subscribeRun } from '../player/parkour';

const STICK_RADIUS = 52;
const DEAD_ZONE = 10;
const SPRINT_REACH = 1.35;
const LOOK_SCALE = 9;
const TAP_MS = 300;
const TAP_SLOP = 10;

const BUTTON =
  'pointer-events-auto flex touch-none items-center justify-center border-2 border-black/80 bg-[#4a4a52]/55 text-white shadow-[inset_2px_2px_0_rgba(255,255,255,0.35),inset_-2px_-2px_0_rgba(0,0,0,0.35)]';
const PRESSED = 'bg-[#c9c9d2]/70 text-[#1a1a1f]';

const ICONS = {
  up: 'M7 4h2v2h2v2h2v2h2v2H1v-2h2V8h2V6h2z',
  down: 'M1 4h14v2h-2v2h-2v2H9v2H7v-2H5V8H3V6H1z',
  sneak: 'M7 1h2v2h2v2h2v2h2v2h-2v2h-2v2H9v2H7v-2H5v-2H3V9H1V7h2V5h2V3h2z',
  pause: 'M3 2h4v12H3zM9 2h4v12H9z',
  zoom: 'M5 1h4v2h2v2h1v4h-1v1h1v1h1v1h1v1h1v2h-2v-1h-1v-1h-1v-1h-1v-1H9v1H5v-1H3V9H2V5h1V3h2zM5 4v1H4v4h1v1h4V9h1V5H9V4z',
  restart: 'M4 2h7v2h2v2h2v4h-2v2h-2v2H4v-2H2v-2h3v1h5v-1h2V6h-2V5H6v2h2v2H1V2h2v2h1z',
};

type Look = { x: number; y: number; at: number; dragged: boolean };

function useLookDrag() {
  const looks = useRef(new Map<number, Look>());

  const start = (e: PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    looks.current.set(e.pointerId, { x: e.clientX, y: e.clientY, at: e.timeStamp, dragged: false });
  };

  const move = (e: PointerEvent) => {
    const look = looks.current.get(e.pointerId);
    if (!look) return;
    const x = e.clientX - look.x;
    const y = e.clientY - look.y;
    let scale = LOOK_SCALE;
    if (!look.dragged) {
      const distance = Math.hypot(x, y);
      if (distance < TAP_SLOP) return;
      look.dragged = true;
      scale *= 1 - TAP_SLOP / distance;
    }
    turnCamera(x * scale, y * scale);
    look.x = e.clientX;
    look.y = e.clientY;
  };

  const end = (e: PointerEvent) => {
    const look = looks.current.get(e.pointerId);
    looks.current.delete(e.pointerId);
    return look !== undefined && !look.dragged && e.type === 'pointerup' && e.timeStamp - look.at < TAP_MS;
  };

  return { start, move, end };
}

function TouchButton({
  label,
  icon,
  pressed = false,
  className,
  onDown,
  onUp,
}: {
  label: string;
  icon: keyof typeof ICONS;
  pressed?: boolean;
  className: string;
  onDown: () => void;
  onUp?: () => void;
}) {
  const look = useLookDrag();
  const release = (e: PointerEvent) => {
    look.end(e);
    onUp?.();
  };
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      onPointerDown={(e) => {
        look.start(e);
        onDown();
      }}
      onPointerMove={look.move}
      onPointerUp={release}
      onPointerCancel={release}
      className={`${BUTTON} ${pressed ? PRESSED : ''} ${className}`}
    >
      <svg viewBox="0 0 16 16" aria-hidden className="size-1/2 fill-current" shapeRendering="crispEdges">
        <path fillRule="evenodd" d={ICONS[icon]} />
      </svg>
    </button>
  );
}

function Joystick() {
  const base = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLDivElement>(null);
  const pointer = useRef<number | null>(null);
  const center = useRef({ x: 0, y: 0 });

  const place = (x: number, y: number, sprint: boolean) => {
    knob.current!.style.transform = `translate(${x}px, ${y}px)`;
    base.current!.toggleAttribute('data-sprint', sprint);
  };

  const steer = (e: PointerEvent) => {
    const x = e.clientX - center.current.x;
    const y = e.clientY - center.current.y;
    const distance = Math.hypot(x, y);
    const scale = Math.min(1, STICK_RADIUS / (distance || 1));
    const sprint = distance > STICK_RADIUS * SPRINT_REACH && -y > Math.abs(x);
    place(x * scale, y * scale, sprint);
    if (distance < DEAD_ZONE) releaseStick();
    else moveStick(x, y, sprint);
  };

  const release = (e: PointerEvent) => {
    if (e.pointerId !== pointer.current) return;
    pointer.current = null;
    base.current!.style.translate = '';
    place(0, 0, false);
    releaseStick();
  };

  return (
    <div
      data-testid="stick"
      className="pointer-events-auto absolute bottom-0 left-0 h-[62%] w-[40%] touch-none portrait:h-[45%] portrait:w-1/2"
      onPointerDown={(e) => {
        if (pointer.current !== null) return;
        pointer.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        const rest = base.current!.getBoundingClientRect();
        center.current = { x: e.clientX, y: e.clientY };
        base.current!.style.translate = `${e.clientX - rest.left - rest.width / 2}px ${e.clientY - rest.top - rest.height / 2}px`;
        steer(e);
      }}
      onPointerMove={(e) => {
        if (e.pointerId === pointer.current) steer(e);
      }}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <div
        ref={base}
        className="group absolute bottom-[calc(1.5rem+env(safe-area-inset-bottom))] left-[calc(1.5rem+env(safe-area-inset-left))] flex size-[124px] items-center justify-center rounded-full border-2 border-black/70 bg-[#1e1e24]/40 shadow-[inset_0_0_0_2px_rgba(255,255,255,0.25)] data-sprint:border-white"
      >
        <div
          ref={knob}
          className="size-14 rounded-full border-2 border-black/80 bg-[#c9c9d2]/70 shadow-[inset_2px_2px_0_rgba(255,255,255,0.6)] group-data-sprint:bg-white"
        />
      </div>
    </div>
  );
}

function Corner({ className, children }: { className: string; children: ReactNode }) {
  return (
    <div className={`absolute right-[max(1.5rem,calc(1rem+env(safe-area-inset-right)))] flex ${className}`}>
      {children}
    </div>
  );
}

export default function TouchControls({ onPause }: { onPause: () => void }) {
  const look = useLookDrag();
  const flying = useFlying();
  const jumping = useHeld('jump');
  const sneaking = useHeld('sneak');
  const zooming = useHeld('zoom');
  const running = useSyncExternalStore(subscribeRun, getRunView, () => null) !== null;
  const descending = useRef(false);

  useEffect(() => clearInput, []);
  useEffect(() => {
    if (flying) setHeld('sneak', false);
  }, [flying]);

  const endLook = (e: PointerEvent<HTMLDivElement>) => {
    if (!look.end(e)) return;
    const { left, top, width, height } = e.currentTarget.getBoundingClientRect();
    pressTap({ x: ((e.clientX - left) / width) * 2 - 1, y: 1 - ((e.clientY - top) / height) * 2 });
  };

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="absolute inset-0 z-10 touch-none select-none [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none]"
    >
      <div
        data-testid="look"
        className="absolute inset-0 touch-none"
        onPointerDown={look.start}
        onPointerMove={look.move}
        onPointerUp={endLook}
        onPointerCancel={look.end}
      />
      <Joystick />
      <Corner className="top-[max(1.5rem,calc(0.75rem+env(safe-area-inset-top)))] gap-2 portrait:flex-col-reverse">
        {running && <TouchButton label="Restart parkour" icon="restart" className="size-11" onDown={pressRestart} />}
        <TouchButton
          label="Zoom"
          icon="zoom"
          pressed={zooming}
          className="size-11"
          onDown={() => setHeld('zoom', !zooming)}
        />
        <TouchButton label="Pause" icon="pause" className="size-11" onDown={() => {}} onUp={onPause} />
      </Corner>
      <Corner className="bottom-[calc(1.5rem+env(safe-area-inset-bottom))] items-end gap-3">
        <TouchButton
          label={flying ? 'Fly down' : 'Sneak'}
          icon={flying ? 'down' : 'sneak'}
          pressed={sneaking}
          className="size-14"
          onDown={() => {
            descending.current = flying;
            setHeld('sneak', flying || !sneaking);
          }}
          onUp={() => {
            if (descending.current) setHeld('sneak', false);
            descending.current = false;
          }}
        />
        <TouchButton
          label={flying ? 'Fly up' : 'Jump'}
          icon="up"
          pressed={jumping}
          className="size-[72px]"
          onDown={pressJump}
          onUp={() => setHeld('jump', false)}
        />
      </Corner>
    </div>
  );
}
