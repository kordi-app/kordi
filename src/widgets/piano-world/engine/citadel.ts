import { createLift, LIFT } from "./falls-lift";
import type { Solid } from "./terrain";
import { WORLD_CONTRACT } from "./world-contract";

export const KEEP = WORLD_CONTRACT.citadel;
export const freight = { ...LIFT, ...KEEP.lift };
export const cargo = createLift(freight);
export type Way = keyof typeof KEEP.switches;
export const ways = Object.keys(KEEP.switches) as Way[];
export const keepState = {
  open: new Set<string>(),
  found: new Set<number>(),
  progress: Object.fromEntries(ways.map((k) => [k, 0])) as Record<Way, number>,
};
export const citadelSolids: Solid[] = [];
export type Style = "court" | "canal" | "roof" | "wood" | "garden" | "tower" | "iron";
export interface Block {
  x: number;
  z: number;
  top: number;
  w: number;
  d: number;
  h: number;
  style: Style;
  way?: Way;
}
export const paving: Block[] = [];
export const masonry: Block[] = [];
export const flights: { treads: Block[]; dx: number; dz: number }[] = [];
export const turrets: { x: number; z: number; base: number; r: number; height: number; cap: number }[] = [];

function solid(b: Block): Solid {
  const { x, z, w, d, top, h, way } = b;
  const s: Solid = { foot: { shape: "box", x, z, w, d }, top, bottom: top - h };
  if (way) s.isPresent = () => (way === "gate" ? keepState.progress.gate < 0.62 : keepState.progress[way] > 0.96);
  citadelSolids.push(s);
  return s;
}
function block(
  x1: number,
  x2: number,
  z1: number,
  z2: number,
  top: number,
  h: number,
  style: Style,
  way?: Way,
): Block {
  return { x: (x1 + x2) / 2, z: (z1 + z2) / 2, w: x2 - x1, d: z2 - z1, top, h, style, way };
}
function deck(x1: number, x2: number, z1: number, z2: number, y: number, style: Style = "court", way?: Way) {
  const b = block(x1, x2, z1, z2, y, 0.56, style, way);
  paving.push(b);
  solid(b);
}
function wall(x: number, z: number, w: number, d: number, y: number, h: number, style: Style = "tower", way?: Way) {
  const b = { x, z, w, d, top: y + h, h, style, way };
  masonry.push(b);
  solid(b);
}
function tower(x: number, z: number, base: number, r: number, height: number, cap: number) {
  turrets.push({ x, z, base, r, height, cap });
  citadelSolids.push({ foot: { shape: "circle", x, z, r: r + 0.25 }, bottom: base, top: base + height + cap });
}

// The same treads feed the renderer, horizontal collision, and continuous foot height.
function steps(x: number, z: number, y: number, dx: number, dz: number, rise: number, width = 5, way?: Way) {
  const treads: Block[] = [];
  for (let i = 0; i < rise * 4; i++) {
    const at = (i + 0.5) * 0.5;
    const t: Block = {
      x: x + dx * at,
      z: z + dz * at,
      w: dx ? 0.5 : width,
      d: dz ? 0.5 : width,
      top: y + (i + 1) / 4,
      h: 0.5,
      style: "court",
      way,
    };
    treads.push(t);
    solid(t).stair = { dx, dz, rise: 0.25, run: 0.5 };
    for (const side of [-1, 1]) {
      const rail = {
        ...t,
        x: t.x + (side * dz * width) / 2,
        z: t.z + (side * dx * width) / 2,
        w: dx ? 0.5 : 0.12,
        d: dz ? 0.5 : 0.12,
        top: t.top + 0.91,
        h: 1.15,
      };
      solid(rail);
    }
  }
  flights.push({ treads, dx, dz });
}

// Southern approach. The open slot in the paving leads down to the tidal canal.
deck(-53, 53, 50, 57, 12);
deck(-53, 9, 34, 50, 12);
deck(15, 53, 34, 50, 12);
deck(-33, 9, 26, 34, 12);
deck(15, 33, 26, 34, 12);
steps(12, 26, 0, 0, 1, 12, 6);
wall(0, 34, 6, 0.58, 12, 6, "iron", "gate");
for (const side of [-1, 1]) {
  const a = side * 40;
  wall(side * 6, 34, 6, 2.6, 12, 10);
  wall(side * 24, 34, 18, 2.6, 12, 10);
  wall(side * 12, 34, 6, 2.6, 12, 10);
  tower(side * 10.4, 34, 11.5, 3.25, 14, 5);
  tower(side * 30, 34, 10, 3.4, 18, 7);
  // The front wall has passable side routes on both flanks.
  steps(a, 40, 12, 0, -1, 10, 6);
  deck(a - 7, a + 7, 8, 20, 22);
  steps(side * 13, 15, 12, side, 0, 10);
  steps(a, 8, 22, 0, -1, 10, 6);
  deck(a - 10, a + 10, -30, -12, 32, "roof");
  steps(side * 44, -24, 32, -side, 0, 13, 5.5);
  tower(side * 55, -26, -2, 4, 51, 9);
  tower(side * 53, 25, -2, 4.5, 32, 8);
}
wall(0, 34, 6, 2.6, 18, 4);
wall(0, 57, 108, 1, 12, 2);
deck(-33, 33, -3, 26, 12);
deck(-33, -14, -10, -3, 12);
deck(-2, 33, -10, -3, 12);
deck(-33, 33, 8, 12, 22, "wood", "bridge");
deck(33, 47, -10, 8, 22);
deck(47, 67, -10, 20, 22);
deck(-64, -47, 4, 20, 22);

// The basement runs below the courtyard. A second jail passage reaches the barracks.
deck(8, 16, 11, 26, 0, "canal");
deck(-26, 8, 10, 22, 0, "canal");
deck(8, 16, 10, 11, 0, "canal");
deck(16, 30, 8, 22, 0, "canal");
steps(-18, 10, 0, 0, -1, 6);
deck(-28, -14, -10, -2, 6, "canal");
steps(-14, -6, 6, 1, 0, 6);
deck(-22, 42, -19, -10, 6, "canal");
deck(31, 42, -10, 0, 6, "canal");
export const climbs = [
  { way: "hatch", bottom: KEEP.switches.hatch, top: 22 },
  { way: "ladder", bottom: KEEP.switches.ladder, top: 12 },
] as const;

// The ship is a real crossing, with an extendable gangplank at its east end.
deck(-30, -23, -17, -13, 32, "wood");
deck(-23, 23, -18, -12, 32, "wood");
deck(23, 30, -17, -13, 32, "wood", "plank");
deck(46, 51, -12, -7, 30, "wood");
deck(46, 51, -7, -2, 27, "roof");
deck(46, 51, -2, 3, 24.5, "wood");
deck(-18, 18, -27, -21, 45);
steps(0, -27, 45, 0, -1, 7);
steps(-15, -27, 45, 0, -1, 7, 4, "postern");
deck(-25, 24, -56, -41, 52, "garden");
steps(24, -47, 52, 1, 0, 8, 6);
deck(40, 70, -59, -26, 60);
deck(-22, -16, -41, -10, 12, "wood");
for (const s of [-1, 1]) {
  tower(s * 23, -57, -2, 3, 60, 7);
  tower(s * 34, -35, -2, 5, s < 0 ? 62 : 46, 10);
  tower(s * 62, 40, -2, 4.6, 26, 6);
}
tower(64, -54, 0, 4.2, 74, 14);
tower(44, -55, 0, 3, 65, 9);
tower(66, -30, 0, 3, 65, 9);
tower(-55, -9, 0, 5, 47, 11);

const foot = { shape: "circle", x: freight.x, z: freight.z, r: freight.radius } as const;
citadelSolids.push({
  foot,
  get top() {
    return cargo.fallsLift.y;
  },
  get bottom() {
    return cargo.fallsLift.y - 0.31;
  },
  get oneWay() {
    return cargo.fallsLift.direction < 0;
  },
});

// Bays face the path. Their backs, party walls, lintels and roofs are solid too.
export interface Bay {
  x: number;
  z: number;
  y: number;
  face: number;
  style: Style;
}
export const bays: Bay[] = [];
function gallery(x: number, z: number, y: number, count: number, face: number, style: Style) {
  for (let i = 0; i < count; i++) {
    const cx = x + i * 6;
    bays.push({ x: cx, z, y, face, style });
    wall(cx, z - face * 2.8, 6, 0.4, y, 4.7, style);
    if (i === 0) wall(cx - 2.87, z, 0.26, 5.6, y, 4.7, style);
    wall(cx + 2.87, z, 0.26, 5.6, y, 4.7, style);
    for (const s of [-1, 1]) wall(cx + s * 2.18, z + face * 2.64, 1.5, 0.38, y, 4.7, style);
    wall(cx, z + face * 2.64, 3, 0.38, y + 3.45, 1.25, style);
    wall(cx, z, 6, 6, y + 4.68, 0.25, "roof");
    for (const side of [-1, 1])
      for (let tile = 0; tile < 5; tile++) {
        const ridge = y + 5.88 - 0.28 * tile;
        const slab = solid({
          x: cx,
          z: z + side * (0.4 + tile * 0.68),
          w: 6,
          d: 0.72,
          top: ridge,
          h: 0.24,
          style: "roof",
        });
        slab.stair = { dx: 0, dz: -side, rise: 0.28, run: 0.68 };
      }
    wall(cx - 1.54, z - face * 1.54, 1.8, 1.1, y, 1.1, "wood");
  }
}
gallery(-29, 1, 12, 2, 1, "court");
gallery(-11, 1, 12, 4, 1, "court");
gallery(22, 1, 12, 2, 1, "court");
gallery(-27, 30, 12, 4, -1, "court");
gallery(19, 30, 12, 2, -1, "court");
gallery(51, 16, 22, 3, -1, "wood");
gallery(-60, 8, 22, 2, 1, "wood");
gallery(-22, 18, 0, 2, -1, "canal");
gallery(-18, -16, 6, 9, 1, "canal");
gallery(-19, -52, 52, 7, 1, "garden");
gallery(45, -30, 60, 3, -1, "tower");
// Hidden amber seals mark individual visits, independent of channel shortcuts.
export const seals = [
  ...[0, 5, 8, 13, 16, 18, 19, 21, 24, 28, 33, 38].map((i) => {
    const b = bays[i];
    return { x: b.x + 1.35, y: b.y, z: b.z - b.face * 1.3 };
  }),
  { x: 26, y: 0, z: 13 },
  { x: 48, y: 27, z: -4.5 },
  { x: 58, y: 60, z: -54 },
];

// Retaining walls and buttressed curtain walls carry the upper terraces to the sea.
// The canal and lift pier remain open behind them.
export const supports = [
  [-25, -42, -9, 4, 48, 2],
  [24, -42, -9, 4, 48, 2],
  [0, -54, -9, 44, 52, 3],
  [0, -51, -9, 13, 51, 6],
  [52, -56, -9, 29, 57, 3],
  [66, -41, -9, 5, 59, 28],
  [54, -28, -9, 22, 58, 3],
  [44, -42, -9, 4, 58, 25],
  [-47, -25, -9, 4, 31, 9],
  [-34, -28, -9, 7, 31, 3],
  [33, -27, -9, 6, 31, 3],
  [49, -25, -9, 3, 31, 10],
  [-45, 1, -9, 4, 22, 18],
  [44, 2, -9, 4, 21, 12],
  [-57, 10, -9, 11, 21, 9],
  [62, 10, -9, 8, 21, 12],
  [-31, 12, -9, 3, 11, 40],
  [31, 16, -9, 2, 11, 20],
  [-37, 49, -9, 28, 11, 12],
  [36, 49, -9, 28, 11, 12],
  [0, 55, -9, 47, 11, 3],
] as const;
for (const [x, z, base, w, top, d] of supports) wall(x, z, w, d, base, top - base);
export const parapets = [
  [55, -58.68, 30, 0.52, 60],
  [69.68, -42, 0.52, 33, 60],
  [55, -26.32, 30, 0.52, 60],
  [40.32, -34, 0.52, 15, 60],
  [40.32, -56, 0.52, 6, 60],
  [0, -55.7, 48, 0.5, 52],
  [23.65, -53, 0.48, 5, 52],
  [-24.65, -48, 0.48, 14, 52],
  [-45, 19.7, 3, 0.5, 22],
  [-63.65, 12, 0.55, 16, 22],
  [66.65, 5, 0.55, 30, 22],
  [-52.65, 45, 0.5, 22, 12],
  [52.65, 45, 0.5, 22, 12],

  [-48, -29.7, 4, 0.45, 32],
  [40, -29.7, 20, 0.45, 32],
] as const;
for (const [x, z, w, d, y] of parapets) wall(x, z, w, d, y, 0.75, "court");
export const planters = [
  [-22, -45, 52],
  [-9, -44, 52],
  [9, -44, 52],
  [21, -44, 52],
  [-46, 16, 22],
  [61, 4, 22],
  [-30, 47, 12],
  [30, 47, 12],
  [-27, 22, 12],
  [27, 22, 12],
  [48, -54, 60],
  [60, -30, 60],
] as const;
for (const [x, z, y] of planters) {
  citadelSolids.push({ foot: { shape: "circle", x, z, r: 1.18 }, bottom: y, top: y + 3 });
}

// A clear, straight path across the stern and out of the nave to the awnings.
// Keep the masonry and collision positions together as these pillars flank the exit.
export const naveWall = 49.65;
export const mastX = [-13, 0, 13] as const;
export const mastZ = -17.62;
function obstacle(x: number, z: number, w: number, d: number, bottom: number, top: number) {
  citadelSolids.push({ foot: { shape: "box", x, z, w, d }, bottom, top });
}
for (const x of mastX) obstacle(x, mastZ, 0.54, 0.54, 32, x === 0 ? 48 : 43);
for (const x of [32, naveWall]) {
  for (const z of [-29.5, -12.5]) obstacle(x, z, 0.93, 1.06, 32, 48);
}
for (let i = 0; i < 4; i++) obstacle(naveWall, -28 + 5 * i, 1.84, 1.84, 32, 52);
obstacle(naveWall + 0.85, -20.5, 0.35, 15.15, 32.5, 51.5);
for (const side of [-1, 1]) {
  obstacle(side * 3.5, 55.5, 1.3, 2.7, 11, 15.8);
  for (const z of [-26.4, -21.6]) obstacle(side * 11, z, 2.06, 1.28, 0, 44.4);
}
