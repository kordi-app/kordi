import { LOOKOUT, SUMMIT, type Deck } from "./falls-trail";
import type { Solid } from "./terrain";

// West of the lift. The bank, instrument and forest stairs use the same
// dimensions for rendering and for the terrain buckets.
export const SCORE = [60, 62, 64, 62, 60] as const;
export const PIANO = { x: -86, z: -46.25 };
export const GATE = { x: -89.5, z: -42.58 };
export const GROTTO = { x: -93.35, z: -31, top: 10.25 };
export const summit = { found: false, open: false, matched: 0, note: null as number | null };
export function enterSummit(found: boolean, open: boolean) {
  summit.found = found || open;
  summit.open = open;
  summit.matched = 0;
  summit.note = null;
}

/** The score is a clue. Anyone who plays the phrase can open the door.
 * Stepping off between notes is allowed, and a wrong C starts another try. */
export function stepSummit(pos: { x: number; y: number; z: number }, grounded: boolean, midi: number | null) {
  if (
    !summit.found &&
    grounded &&
    Math.abs(pos.y - LOOKOUT.top) < 0.08 &&
    Math.hypot(pos.x - LOOKOUT.x, pos.z - LOOKOUT.z) < LOOKOUT.radius + 0.16
  ) {
    summit.found = true;
    return "score";
  }
  const nearby = Math.abs(pos.x - PIANO.x) < 5.5 && Math.abs(pos.z - PIANO.z) < 4.2 && pos.y > SUMMIT - 0.3;
  if (!nearby) {
    summit.matched = 0;
    summit.note = null;
    return;
  }
  const next = grounded ? midi : null;
  if (next === summit.note) return;
  summit.note = next;
  if (summit.open || next === null) return;
  summit.matched = next === SCORE[summit.matched] ? summit.matched + 1 : next === SCORE[0] ? 1 : 0;
  if (summit.matched === SCORE.length) {
    summit.open = summit.found = true;
    return "open";
  }
}

const whites = [60, 62, 64, 65, 67, 69, 71, 72];
export const PIANO_KEYS = [
  ...whites.map((midi, i) => ({ midi, black: false, x: PIANO.x + i - 3.5, z: PIANO.z, w: 1, d: 2.48, top: SUMMIT + 0.13 })),
  ...[0, 1, 3, 4, 5].map((i) => ({
    midi: whites[i] + 1,
    black: true,
    x: PIANO.x + i - 3,
    z: PIANO.z - 0.53,
    w: 0.42,
    d: 1.34,
    top: SUMMIT + 0.29,
  })),
];
export const BANK: Deck = { x: -76.4, z: -46.25, w: 9.2, d: 3.2, top: SUMMIT };
export const STAGE: Deck = { x: -86, z: -45.15, w: 10, d: 5.3, top: SUMMIT };
export const TERRACES: Deck[] = [
  { x: -91.65, z: -31, w: 7.3, d: 3, top: GROTTO.top },
  { x: -73.5, z: -31, w: 3, d: 3, top: 3.75 },
];

function stairs(x: number, z: number, top: number, count: number, dx: number, dz: number) {
  const steps = Array.from({ length: count }, (_, i) => ({
    x: x + dx * (i + 0.5) * 0.5,
    z: z + dz * (i + 0.5) * 0.5,
    w: dx ? 0.5 : 3,
    d: dz ? 0.5 : 3,
    top: top - (i + 1) * 0.25,
  }));
  return { x, z, top, dx, dz, steps };
}
export const FOREST_STEPS = [
  stairs(GATE.x, -42.5, SUMMIT, 20, 0, 1),
  stairs(-88, -31, GROTTO.top, 26, 1, 0),
  stairs(-73.5, -29.5, 3.75, 15, 0, 1),
];

type Rail = [number, number, number, number, number];
export const SUMMIT_RAILS: Rail[] = [
  [-81, -47.7, -71.8, -47.7, SUMMIT],
  [-81, -44.8, -71.8, -44.8, SUMMIT],
  [-90.88, -47.65, -81.12, -47.65, SUMMIT],
  [-90.88, -47.6, -90.88, -42.57, SUMMIT],
  [-81.12, -44.78, -81.12, -42.62, SUMMIT],
  [-88.12, -42.62, -81.18, -42.62, SUMMIT],
];
export const FOREST_RAILS: Rail[] = [
  [-95.16, -32.36, -91, -32.36, GROTTO.top],
  [-95.16, -32.3, -95.16, -29.66, GROTTO.top],
  [-95.1, -29.64, -88.08, -29.64, GROTTO.top],
  [-74.97, -32.35, -72.14, -32.35, 3.75],
  [-72.14, -32.3, -72.14, -29.53, 3.75],
];
const slab = ({ x, z, w, d, top }: Deck): Solid => ({ foot: { shape: "box", x, z, w, d }, top, bottom: top - 0.32 });
const rail = ([x, z, u, v, y]: Rail): Solid => ({
  foot: { shape: "box", x: (x + u) / 2, z: (z + v) / 2, w: Math.abs(x - u) + 0.1, d: Math.abs(z - v) + 0.1 },
  bottom: y - 0.1,
  top: y + 0.87,
});
export const PETALS = [76, 79, 84, 88, 91].map((midi, i) => ({
  midi,
  x: GROTTO.x + Math.cos(i * Math.PI * 0.4) * 1.18,
  z: GROTTO.z + Math.sin(i * Math.PI * 0.4) * 0.87,
  top: GROTTO.top + 0.11,
}));
const open = () => summit.open;
const hidden: Solid[] = [
  ...FOREST_RAILS.slice(3).map(rail),
  slab(TERRACES[1]),
  ...FOREST_STEPS.flatMap(({ steps, dx, dz }) =>
    steps.flatMap((step) => [
      slab(step),
      ...[-1, 1].map((side) =>
        slab({
          ...step,
          x: step.x + side * dz * 1.38,
          z: step.z + side * dx * 1.38,
          w: dx ? 0.5 : 0.1,
          d: dz ? 0.5 : 0.1,
          top: step.top + 0.86,
        }),
      ),
    ]),
  ),
];
export const SUMMIT_SOLIDS: Solid[] = [
  slab(TERRACES[0]),
  ...FOREST_RAILS.slice(0, 3).map(rail),
  ...PETALS.map(
    ({ midi, x, z, top }): Solid => ({
      foot: { shape: "circle", x, z, r: 0.43 },
      top,
      bottom: GROTTO.top,
      sound: { voice: "harp", midi },
      tag: "petal:" + midi,
    }),
  ),
  slab(BANK),
  slab(STAGE),
  ...SUMMIT_RAILS.map(rail),
  ...PIANO_KEYS.map((key) => ({ ...slab(key), piano: { midi: key.midi, black: key.black } })),
  {
    foot: { shape: "box", x: GATE.x, z: GATE.z, w: 2.86, d: 0.18 },
    bottom: SUMMIT - 0.18,
    top: SUMMIT + 3,
    isPresent: () => !summit.open,
  },
  // The crystal garden is visible below the piano even before the path unfolds.
  ...hidden.map((s) => ({ ...s, isPresent: open })),
];
