import type { Solid } from "./terrain";

type Point = { x: number; z: number };
type Deck = Point & { w: number; d: number; top: number };
export const ALLEY_X = 8.45;
export const ALLEY_GATE = { x: ALLEY_X, z: -12.65, w: 2.8, d: 0.24, h: 2.55 };
export const ALLEY_ROOF: Deck = { x: ALLEY_X, z: -19.15, w: 4.5, d: 4.15, top: 2.24 };
export const ALLEY_STAIRS: readonly Deck[] = Array.from({ length: 7 }, (_, i) => ({
  x: ALLEY_X, z: -13.5 - i * 0.55, w: 2.5, d: 0.55, top: 0.32 * (i + 1),
}));
export const ALLEY_KEYS = [0, 1, 2, 3].map((i) => ({
  x: 10.2 + 0.82 * i, z: -10.7, w: 0.77, d: 1.36, midi: [60, 63, 67, 70][i],
  color: ["#68eed8", "#ffa5d5", "#fdc778", "#aba0ff"][i],
}));
const CAT_STOPS = [
  { x: ALLEY_X, y: 0, z: -11.87, near: 4.3 },
  { x: ALLEY_X, y: 0, z: -13.04, near: 1.7 },
  { x: ALLEY_X, y: 2.24, z: -17.61, near: 0 },
  { x: 7.3, y: 2.24, z: -19.55, near: 0 },
];
const SHUTTER_SECONDS = 1.05;

export const alleyRun = {
  openedAt: null as number | null,
  shutter: 0,
  key: -1,
  strikes: ALLEY_KEYS.map(() => -Infinity),
  lastStrike: -Infinity,
  reachedRoof: false,
  catLeg: 0,
  catFraction: 0,
  catDistance: 0,
  catMoving: false,
};

export function enterNeonAlley() {
  alleyRun.openedAt = null;
  alleyRun.shutter = 0;
  alleyRun.key = -1;
  alleyRun.strikes.fill(-Infinity);
  alleyRun.lastStrike = -Infinity;
  alleyRun.reachedRoof = false;
  alleyRun.catLeg = 0;
  alleyRun.catFraction = 0;
  alleyRun.catDistance = 0;
  alleyRun.catMoving = false;
}

function overlaps(point: Point, area: Point & { w: number; d: number }) {
  return Math.abs(point.x - area.x) <= area.w / 2 && Math.abs(point.z - area.z) <= area.d / 2;
}

export function stepNeonAlley(pos: Point & { y: number }, grounded: boolean, now: number, dt: number) {
  const key = grounded && pos.y < 0.15 ? ALLEY_KEYS.findIndex((pad) => overlaps(pos, pad)) : -1;
  const hit = key >= 0 && key !== alleyRun.key ? key : -1;
  alleyRun.key = key;
  if (hit >= 0) {
    alleyRun.openedAt ??= now;
    alleyRun.strikes[hit] = now;
    alleyRun.lastStrike = now;
  }
  let roof = false;
  alleyRun.catMoving = false;
  if (alleyRun.openedAt !== null) {
    alleyRun.shutter = Math.min(1, (now - alleyRun.openedAt) / SHUTTER_SECONDS);
    const from = CAT_STOPS[alleyRun.catLeg], to = CAT_STOPS[alleyRun.catLeg + 1];
    if (alleyRun.shutter === 1 && to &&
      (alleyRun.catFraction > 0 || Math.hypot(pos.x - from.x, pos.z - from.z) <= from.near || from.near === 0)) {
      alleyRun.catMoving = true;
      const distance = Math.hypot(to.x - from.x, to.z - from.z);
      const before = alleyRun.catFraction;
      const speed = alleyRun.catLeg === 0 ? 1.38 : 1.96;
      alleyRun.catFraction = Math.min(1, before + dt * speed / distance);
      alleyRun.catDistance += (alleyRun.catFraction - before) * Math.hypot(distance, to.y - from.y);
      if (alleyRun.catFraction >= 1) {
        alleyRun.catLeg++;
        alleyRun.catFraction = 0;
      }
    }
    if (!alleyRun.reachedRoof && grounded && pos.y >= ALLEY_ROOF.top - 0.07 && overlaps(pos, ALLEY_ROOF)) {
      alleyRun.reachedRoof = roof = true;
    }
  }
  return { hit, roof };
}

export function alleyCatPose() {
  const from = CAT_STOPS[alleyRun.catLeg];
  const to = CAT_STOPS[alleyRun.catLeg + 1] ?? from;
  const t = Math.min(1, alleyRun.catFraction);
  const z = from.z + (to.z - from.z) * t;
  // The spine spans more than one tread. Follow the incline instead of
  // snapping the whole body up one riser whenever its centre crosses an edge.
  const rise = Math.min(1, Math.max(0, (ALLEY_STAIRS[0].z + ALLEY_STAIRS[0].d - z) / (ALLEY_STAIRS.length * ALLEY_STAIRS[0].d)));
  return {
    x: from.x + (to.x - from.x) * t, y: rise * ALLEY_ROOF.top, z,
    pitch: -0.49 * Math.min(1, rise * 6, (1 - rise) * 6),
    yaw: alleyRun.catLeg === CAT_STOPS.length - 1 || alleyRun.shutter < 0.45 ? Math.PI * 0.1 : Math.atan2(to.x - from.x, to.z - from.z),
  };
}

const deckSolid = ({ x, z, w, d, top }: Deck): Solid =>
  ({ foot: { shape: "box", x, z, w, d }, bottom: 0, top, platform: true });

export const NEON_ALLEY_SOLIDS: readonly Solid[] = [
  ...ALLEY_STAIRS.map(deckSolid),
  deckSolid(ALLEY_ROOF),
  // Shutter collider stays until the opening is fully clear. It never closes on the player.
  { foot: { shape: "box", x: ALLEY_GATE.x, z: ALLEY_GATE.z, w: ALLEY_GATE.w, d: ALLEY_GATE.d },
    bottom: 0, top: ALLEY_GATE.h, isPresent: () => alleyRun.shutter < 1 },
  ...[-1, 1].map((side): Solid => ({
    foot: { shape: "box", x: ALLEY_X + side * 1.53, z: -14.86, w: 0.22, d: 4.72 },
    bottom: 0, top: 3.0,
  })),
];
