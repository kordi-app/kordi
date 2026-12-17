import { fallsLift, LIFT, liftPads } from "./falls-lift";
export { LIFT } from "./falls-lift";
import { WORLD_CONTRACT } from "./world-contract";
import type { Solid } from "./terrain";

/** East stair, spring crossing and west lift share the same world coordinates
 * for the models, collision and instrument contacts. North is negative Z. */
export type Deck = { x: number; z: number; w: number; d: number; top: number };
const TREAD = 0.5;
export const RAIL_OFFSET = 1.38;
const WIDTH = 3;
const turns = [
  { x: -49, z: -42.5, top: 3 },
  { x: -39, z: -42.5, top: 6.5 },
  { x: -39, z: -55, top: 11.75 },
  { x: -48.5, z: -55, top: WORLD_CONTRACT.lift.high },
];
export const SUMMIT = turns[3].top;
export const TRAIL_START = { x: turns[0].x, z: -35 };
export const FLIGHTS = turns.map((end, i) => {
  const start = turns[i - 1] ?? { ...TRAIL_START, top: 0 };
  const dx = Math.sign(end.x - start.x),
    dz = Math.sign(end.z - start.z);
  const run = Math.abs(end.x - start.x) + Math.abs(end.z - start.z);
  const length = run - WIDTH / 2 - (i === 0 ? 0 : WIDTH / 2);
  const count = length / TREAD;
  const rise = (end.top - start.top) / count;
  const x = end.x - dx * (length + WIDTH / 2),
    z = end.z - dz * (length + WIDTH / 2);
  const steps = Array.from({ length: count }, (_, j) => ({
    x: x + dx * (j + 0.5) * TREAD,
    z: z + dz * (j + 0.5) * TREAD,
    w: dx ? TREAD : WIDTH,
    d: dz ? TREAD : WIDTH,
    top: start.top + rise * (j + 1),
  }));
  return { x, z, dx, dz, rise, length, top: start.top, steps, landing: { ...end, w: WIDTH, d: WIDTH } };
});

export const CROSSING_Z = -52.5;
export const LOOKOUT = { x: -53, z: -42.5, radius: 0.77, top: 3.1 };
export const LANDINGS: Deck[] = [
  ...FLIGHTS.map((f) => (f.landing.top === SUMMIT ? { ...f.landing, z: -55.125, d: 2.75 } : f.landing)),
  { x: -52.7, z: -42.5, w: 4.4, d: 3, top: 3 }, // lower lookout
  { x: -51.5, z: CROSSING_Z, w: 9, d: 2.5, top: SUMMIT },
  { x: -67.05, z: CROSSING_Z, w: 2.9, d: 2.5, top: SUMMIT },
  { x: -66.55, z: -49.55, w: 2.3, d: 3.4, top: SUMMIT },
  { x: -68.5, z: -46.25, w: 6.6, d: 3.2, top: SUMMIT },
];
export const CHIMES = [72, 76, 79, 81, 84, 81, 79, 72].map((midi, i) => ({
  x: -56 - 1.2 * (i + 0.5),
  z: CROSSING_Z,
  w: 1.2,
  d: 2.5,
  top: SUMMIT + 0.56 * Math.sin((Math.PI * (i + 0.5)) / 8),
  midi,
  tag: `spring-bridge:${i}`,
}));

type Point = [number, number, number];
type Rail = [Point, Point, number];
export const TURN_RAILS: Rail[] = [
  [[-54.75, 3, -41.13], [-50.48, 3, -41.13], 2],
  [[-54.75, 3, -43.87], [-54.75, 3, -41.21], 1],
  [[-54.66, 3, -43.87], [-47.62, 3, -43.87], 3],
  [[-40.38, 6.5, -41.13], [-37.62, 6.5, -41.13], 2],
  [[-37.62, 6.5, -41.26], [-37.62, 6.5, -43.9], 1],
  [[-37.62, 11.75, -53.62], [-37.62, 11.75, -56.36], 1],
  [[-37.75, 11.75, -56.36], [-40.35, 11.75, -56.36], 1],
];
export const CREST_RAILS: Rail[] = [
  [[-49.86, SUMMIT, -56.3], [-47.15, SUMMIT, -56.3], 1],
  [[-49.85, SUMMIT, -56.25], [-49.85, SUMMIT, -53.85], 1],
  [[-49.95, SUMMIT, -53.61], [-55.94, SUMMIT, -53.61], 3],
  [[-47.15, SUMMIT, -51.38], [-55.94, SUMMIT, -51.38], 4],
  [[-65.7, SUMMIT, -53.61], [-68.35, SUMMIT, -53.61], 1],
  [[-68.37, SUMMIT, -53.5], [-68.37, SUMMIT, -51.36], 1],
  [[-67.6, SUMMIT, -51.18], [-67.6, SUMMIT, -47.97], 2],
  [[-65.5, SUMMIT, -51.18], [-65.5, SUMMIT, -47.97], 2],
  [[-71.67, SUMMIT, -47.71], [-68.05, SUMMIT, -47.71], 2],
  [[-65.35, SUMMIT, -47.6], [-65.35, SUMMIT, -44.8], 1],
  [[-47.15, SUMMIT, -53.61], [-47.15, SUMMIT, -51.42], 1],
  [[-68.27, SUMMIT, -44.78], [-65.45, SUMMIT, -44.78], 2],
];
const deck = ({ x, z, w, d, top }: Deck): Solid => ({
  foot: { shape: "box", x, z, w, d },
  top, platform: true,
  bottom: top - 0.32,
});
const liftFoot = { shape: "circle", x: LIFT.x, z: LIFT.z, r: LIFT.radius } as const;
function barrier(x: number, z: number, w: number, d: number, top: number): Solid {
  return { foot: { shape: "box", x, z, w, d }, bottom: top - 0.12, top: top + 0.87 };
}

// Use the same rail spans for the visible ropes and collision. Split sloping
// sections at each tread so the way beneath them stays open.
const barriers = [...TURN_RAILS, ...CREST_RAILS].map(([[x, y, z], [u, , v]]) =>
  barrier((x + u) / 2, (z + v) / 2, Math.abs(x - u) + 0.1, Math.abs(z - v) + 0.1, y),
);
for (const sign of [-1, 1]) {
  for (const { steps, dx, dz } of FLIGHTS) {
    for (const { x, z, w, d, top } of steps) {
      barriers.push(barrier(x + dz * sign * RAIL_OFFSET, z - dx * sign * RAIL_OFFSET, dx ? w : 0.1, dz ? d : 0.1, top));
    }
  }
  for (const key of CHIMES) barriers.push(barrier(key.x, key.z + sign * 1.21, key.w, 0.1, key.top));
}

// Moss shelves in the exported Ravine_Cliff (woodland in model-hall-falls.py).
// Match their crowns, leaving the channel under the bridge and the cave open.
const crown: Solid[] = [
  // x, z, horizontal radii, surface
  [-80.4, -50, 3.2, 3, 12.94], [-76, -49.7, 4, 2.9, 12.57],
  [-72, -50.4, 3.5, 3.1, 13.44], [-69, -49.7, 3.4, 3.1, 14.35],
  [-66.9, -48.6, 2.5, 2.3, 13.12], [-65.3, -52, 2.26, 3.3, 14.13],
  [-65.5, -55.2, 2.1, 3.1, 13.35], [-63.4, -57.1, 2.85, 2.05, 14.88],
  [-59.45, -56.95, 2.66, 2.36, 13.99], [-59, -53.8, 2.2, 2.95, 13.72],
  [-57.34, -49.25, 2.5, 2.95, 13.31], [-53.9, -50.4, 3.8, 3.2, 12.78],
  [-49.7, -50, 3.1, 3, 13.71], [-45.8, -49.8, 3.4, 3.2, 12.66],
].map(([x, z, rx, rz, top]) => ({
  foot: {
    shape: "strip", x, z, w: 2 * rx, d: 2 * rz,
    sectionAt: (at) => ({ x, halfWidth: rx * Math.sqrt(Math.max(0, 1 - ((at - z) / rz) ** 2)) }),
  },
  top, bottom: 10.4, platform: true,
}));

export const TRAIL_SOLIDS: readonly Solid[] = [
  // The first flight is solid stone down to the lawn. Only the timber
  // stairs above it have clearance underneath.
  ...FLIGHTS.flatMap(({ steps, dx, dz, rise }, i) => steps.map((step) => ({
    ...deck(step),
    bottom: i === 0 ? -0.06 : step.top - 0.32,
    stair: { dx, dz, rise, run: TREAD },
  }))),
  ...crown,
  // Close low gaps between decking and rock. Preserve the open lower balcony.
  ...LANDINGS.map((part) => part.top === SUMMIT ? { ...deck(part), bottom: 10.4 } : deck(part)),
  ...barriers,
  {
    foot: { shape: "circle", x: LOOKOUT.x, z: LOOKOUT.z, r: LOOKOUT.radius },
    top: LOOKOUT.top,
    bottom: 3,
    sound: { voice: "harp", midi: 84 },
    tag: "falls-lookout",
  },
  // The arched bridge spans a gap above the cave. Use the level of its two ends.
  ...CHIMES.map((key): Solid => ({ ...deck(key), cameraFloor: SUMMIT, sound: { voice: "crystal", midi: key.midi }, tag: key.tag })),
  {
    foot: { shape: "circle", x: LIFT.x, z: LIFT.upperPadZ, r: LIFT.padRadius },
    get top() { return SUMMIT + LIFT.press * (1 - liftPads.upper); },
    bottom: SUMMIT,
  },
  {
    foot: liftFoot,
    get top() { return LIFT.low - LIFT.press * liftPads.lower; },
    bottom: -1,
  },
  {
    foot: liftFoot,
    platform: true,
    // A person waiting on the lower button must not be pushed sideways by a descending car.
    get oneWay() { return fallsLift.direction < 0; },
    // The deck clears the caller itself. Do not slice the entire cliff behind it.
    get cameraContactOnly() { return fallsLift.direction < 0; },
    get top() {
      return fallsLift.y;
    },
    get bottom() {
      return fallsLift.y - 0.25;
    },
  },
  // The original arch had no walkable roof. Preserve the passage below the spring.
  { foot: { shape: "box", x: -62, z: -52, w: 4, d: 12 }, top: 12.48, bottom: 4.6, platform: true },
];
