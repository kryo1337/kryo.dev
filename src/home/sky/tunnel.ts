const APART = 0.45;
const EARLY = 1.4;
const OPEN = 0.8;
const HELD = 0.25;
const LATE = 1.2;
const COOLED = 0.45;
const WIDTH = 12;
const RAGGED = 7.5;
const SLOW = 14;
const FAST = 38;
const EASE = 9;
const H = 0.04;

export const TUNNEL_STOPS = Math.ceil((EARLY + LATE) / APART) + 2;

type Spot = readonly number[];

interface Stop {
  turn: number;
  spot: Spot;
  force: number;
}

export interface Tunnel {
  stops: Float32Array;
  embers: Float32Array;
  bounds: Float32Array;
}

const apart = (a: Spot, b: Spot) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function smoothstep(low: number, high: number, v: number) {
  const t = Math.min(1, Math.max(0, (v - low) / (high - low)));
  return t * t * (3 - 2 * t);
}

const opened = (ahead: number) => (ahead > 0 ? 1 - smoothstep(OPEN, EARLY, ahead) : 1 - smoothstep(HELD, LATE, -ahead));

export function createTunnel() {
  const stops = new Float32Array(TUNNEL_STOPS * 4);
  const embers = new Float32Array(TUNNEL_STOPS);
  const bounds = new Float32Array(4);
  let route: Stop[] = [];
  let last = 0;

  return {
    forget() {
      route = [];
    },
    follow(time: number, placeAt: (time: number) => Spot): Tunnel | null {
      const first = Math.floor((time - LATE) / APART);
      const eased = 1 - Math.exp((last - time) * EASE);
      last = time;
      route = Array.from({ length: TUNNEL_STOPS }, (_, i) => {
        const turn = first + i;
        const at = turn * APART;
        const known = route.find((stop) => stop.turn === turn);
        if (known && at <= time) return known;
        const wanted = smoothstep(SLOW, FAST, apart(placeAt(at + H), placeAt(at - H)) / (2 * H));
        return { turn, spot: placeAt(at), force: known ? known.force + (wanted - known.force) * eased : wanted };
      });
      const widths = route.map(({ turn, force }) => WIDTH * force * opened(turn * APART - time));
      if (widths.every((width) => width < 0.2)) return null;
      route.forEach(({ turn, spot }, i) => {
        stops.set([...spot, widths[i]], i * 4);
        embers[i] = 1 - smoothstep(0, COOLED, time - turn * APART);
      });
      const middle = [0, 1, 2].map((axis) => route.reduce((sum, { spot }) => sum + spot[axis], 0) / route.length);
      bounds.set([...middle, Math.max(...route.map(({ spot }) => apart(spot, middle))) + WIDTH + RAGGED]);
      return { stops, embers, bounds };
    },
  };
}
