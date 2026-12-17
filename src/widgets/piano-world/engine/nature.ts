import { HALL_TAILOR, HALL_TAILOR_SOLIDS } from "./hall-tailor";
import { HALL_PIERS } from "./hall-pier";
import { HALL_PIER_SOLIDS } from "./hall-pier-physics";
import { INTERACTABLES } from "./interactables";
import {
  CLIFF,
  DRUMS,
  ISLAND_BOUNDS,
  ISLAND_SOLIDS,
  LAMPS,
  PATHS,
  STREAM,
  streamSection,
  TOWER,
  WARP_STONES,
  hash,
} from "./island";
import { REGIONS } from "./regions";
import { SKY_SOLIDS } from "./sky-island";
import { MIRROR_STONE, PLINTH, STANDING_STONES, STATUE, STATUE_CLEARING, STATUE_GLADE, STATUE_SOLIDS } from "./statue";
import { buildTerrain, type Solid } from "./terrain";
import { SUMMIT_SOLIDS } from "./summit";
import { TRAIL_SOLIDS } from "./falls-trail";

/**
 * The island's nature: woods, bushes, rocks, grass and flowers, scattered
 * deterministically (every player sees the same trees) and kept clear of the
 * plaza, paths, water and the musical zones. Tree trunks and big rocks are
 * solid; low bushes, grass and flowers are only scenery.
 */

export interface Tree {
  kind: "oak" | "pine";
  x: number;
  z: number;
  scale: number;
  /** canopy tint 0–1 */
  tint: number;
  turn: number;
}

export interface Prop {
  x: number;
  z: number;
  scale: number;
  turn: number;
  tint: number;
}

type Area = { x0: number; x1: number; z0: number; z1: number } | { x: number; z: number; r: number };

const inArea = (a: Area, x: number, z: number) =>
  "r" in a ? Math.hypot(x - a.x, z - a.z) < a.r : x > a.x0 && x < a.x1 && z > a.z0 && z < a.z1;

const rect = (x: number, z: number, w: number, d: number, margin: number): Area => ({
  x0: x - w / 2 - margin,
  x1: x + w / 2 + margin,
  z0: z - d / 2 - margin,
  z1: z + d / 2 + margin,
});

/**
 * Flower beds along the back of the keyboard plaza, either side of the path to
 * the tower: they frame the plaza against the woods. Only planting (painted
 * soil and flowers you walk through), nothing solid.
 */
export const FLOWER_BEDS: readonly { x: number; z: number; w: number; d: number }[] = [-27.5, -18.5, -9.5, 9.5, 18.5, 27.5].map(
  (offset) => ({ x: 1.5 + offset, z: -11.1, w: 7, d: 1.9 }),
);

/** Places scenery never covers (water, paths, the plaza, the instruments). */
const GROUND_CLEAR: Area[] = [
  ...HALL_PIERS.map(pier => rect(pier.approachX, pier.approachZ,
    pier.outX ? 4 : pier.width, pier.outX ? pier.width : 4, .5)),
  ...FLOWER_BEDS.map((b) => rect(b.x, b.z, b.w, b.d, 0.25)), // the beds have their own planting
  { x0: -36, x1: 36, z0: -9, z1: 15.5 }, // keyboard plaza
  ...PATHS.map((p) => rect(p.x, p.z, p.w, p.d, 0.3)),
  ...DRUMS.map((d) => ({ x: d.x, z: d.z, r: d.r + 0.3 })),
  { x: TOWER.x, z: TOWER.z, r: TOWER.half + 2 },
  { x0: CLIFF.x0 - 1, x1: CLIFF.x1 + 1, z0: CLIFF.back - 10, z1: CLIFF.front + 3.5 }, // cliff, cave, falls pool
  // the dreaming statue: no grass through its plinth, the mirror stone or the standing stones
  { x: STATUE.x, z: STATUE.z, r: PLINTH.r + 0.3 },
  { x: MIRROR_STONE.x, z: MIRROR_STONE.z, r: MIRROR_STONE.r + 0.2 },
  ...STANDING_STONES.map((s) => ({ x: s.x, z: s.z, r: s.r + 0.2 })),
];

/** …plus room around paths and landmarks, kept open of trees, rocks and bushes. */
const SOLID_CLEAR: Area[] = [
  ...GROUND_CLEAR,
  // Keep the south approach and its normal camera sightline clear of tall trees.
  rect(HALL_TAILOR.x, HALL_TAILOR.z + 6, 9.4, 10, 0),
  ...PATHS.map((p) => rect(p.x, p.z, p.w, p.d, 2.2)),
  { x0: -40, x1: 40, z0: -12, z1: 18 },
  { x: 72, z: 0, r: 19 }, // drum valley
  { x: TOWER.x, z: TOWER.z, r: 10 },
  { x0: -90, x1: -34, z0: -27, z1: 28 }, // the pipe forest has its own trees
  { x0: CLIFF.x0 - 4, x1: CLIFF.x1 + 6, z0: CLIFF.back - 12, z1: CLIFF.front + 12 },
  { x0: STREAM.x - 8, x1: STREAM.x + 10, z0: -4, z1: 4 }, // bridge approaches
  // the dreaming statue's clearing in the north-east wood, and the gap in the trees that leads to it
  { x: STATUE.x, z: STATUE.z, r: STATUE_CLEARING },
  STATUE_GLADE,
  ...WARP_STONES.map((w) => ({ x: w.x, z: w.z + 1, r: 4.5 })),
  ...REGIONS.hall.portals.map((p) => ({ x: p.x, z: p.z, r: 3.5 })),
  ...LAMPS.map((l) => ({ x: l.x, z: l.z, r: 1.2 })),
  ...INTERACTABLES.filter((i) => i.region === "hall").map((i) => ({ x: i.x, z: i.z, r: 3 })),
];

const MARGIN = 2;
const insideIsland = (x: number, z: number) =>
  Math.abs(x) < ISLAND_BOUNDS.x - MARGIN && z > ISLAND_BOUNDS.zMin + MARGIN && z < ISLAND_BOUNDS.zMax - MARGIN;
function clearOfStream(x: number, z: number) {
  const section = streamSection(z);
  return Math.abs(x - section.x) > section.halfWidth + 0.6;
}
const groundFree = (x: number, z: number) => insideIsland(x, z) && clearOfStream(x, z) && !GROUND_CLEAR.some((a) => inArea(a, x, z));
const solidFree = (x: number, z: number) => insideIsland(x, z) && clearOfStream(x, z) && !SOLID_CLEAR.some((a) => inArea(a, x, z));

/** Smooth 0–1 field: where woods grow thick (and meadows bloom). */
export function woodland(x: number, z: number) {
  const n =
    Math.sin(x * 0.061 + 1.3) * Math.cos(z * 0.083 - 0.7) +
    0.6 * Math.sin((x + z) * 0.047 + 2.1) +
    0.35 * Math.cos((x - z) * 0.13 - 1.1);
  return Math.min(1, Math.max(0, (n + 1.2) / 2.6));
}

/** Jittered-grid scatter: one candidate per cell, kept when `keep` says so. */
function scatter<T>(step: number, salt: number, make: (x: number, z: number, i: number) => T | null): T[] {
  const out: T[] = [];
  let i = 0;
  for (let gx = -ISLAND_BOUNDS.x; gx <= ISLAND_BOUNDS.x; gx += step) {
    for (let gz = ISLAND_BOUNDS.zMin; gz <= ISLAND_BOUNDS.zMax; gz += step) {
      i++;
      const x = gx + (hash(i, salt) - 0.5) * step * 0.9;
      const z = gz + (hash(i, salt + 1) - 0.5) * step * 0.9;
      const made = make(x, z, i);
      if (made) out.push(made);
    }
  }
  return out;
}

const plantedTrees = scatter<Tree>(4.2, 31, (x, z, i) => {
  if (!solidFree(x, z)) return null;
  const wood = woodland(x, z);
  // thick woods where the field is high, the odd lone tree elsewhere
  if (hash(i, 33) > wood * wood * 1.4 + 0.04) return null;
  // pines up north and in the deep woods, round oaks in the open
  const pine = hash(i, 34) < 0.25 + (z < -20 ? 0.35 : 0) + wood * 0.2;
  return { kind: pine ? "pine" : "oak", x, z, scale: 0.8 + hash(i, 35) * 0.7, tint: hash(i, 36), turn: hash(i, 37) * Math.PI * 2 };
});

// Small openings in the two crowded stands on either side of the northern creek.
const treeOpenings = [{ x: 82, z: -27.6, r: 3.5 }, { x: 34, z: -32.4, r: 2.8 }, { x: 59, z: -38.8, r: 2 }];
const outsideOpening = (tree: Tree) => !treeOpenings.some(area => inArea(area, tree.x, tree.z));
export const TREES: readonly Tree[] = plantedTrees.filter(outsideOpening);

/**
 * Some of the oaks are in blossom: in a few groves across the island, and here
 * and there round the plaza, so the first view has pink in it. (Which trees is
 * all this decides: they're the same trees, drawn pink, shedding petals.)
 */
export const isBlossom = (tree: Tree, i: number) => {
  if (tree.kind !== "oak") return false;
  const grove = Math.sin(tree.x * 0.043 + 0.8) * Math.cos(tree.z * 0.057 + 2.2) > 0.3;
  const byPlaza = Math.abs(tree.x) < 48 && tree.z > -20 && tree.z < 26;
  return hash(i, 38) < (grove ? 0.7 : byPlaza ? 0.4 : 0.03);
};
// Blossom selection uses the original planting order.
export const BLOSSOMS: readonly Tree[] = plantedTrees.filter(isBlossom).filter(outsideOpening);

/** Tree trunks are what you bump into. */
const trunkRadius = (t: Tree) => (t.kind === "pine" ? 0.32 : 0.38) * t.scale;

export const BUSHES: readonly Prop[] = scatter(5, 41, (x, z, i) => {
  if (!solidFree(x, z) || hash(i, 42) > 0.35 + woodland(x, z) * 0.3) return null;
  if (plantedTrees.some((t) => Math.hypot(t.x - x, t.z - z) < 2.2)) return null;
  return { x, z, scale: 0.6 + hash(i, 43) * 0.7, turn: hash(i, 44) * 6.28, tint: hash(i, 45) };
});

export const ROCKS: readonly Prop[] = scatter(7.5, 51, (x, z, i) => {
  if (!solidFree(x, z) || hash(i, 52) > 0.3) return null;
  if (plantedTrees.some((t) => Math.hypot(t.x - x, t.z - z) < 2)) return null;
  return { x, z, scale: 0.35 + hash(i, 53) ** 2 * 1.4, turn: hash(i, 54) * 6.28, tint: hash(i, 55) };
});

/** Mid-scale 0–1 field (mean ≈ 0.5) that gathers grass into clumps instead of an even lawn. */
const clump = (x: number, z: number) =>
  0.5 + 0.3 * Math.sin(x * 0.37 + Math.cos(z * 0.29) * 1.7) * Math.cos(z * 0.41 - x * 0.11) + 0.2 * Math.sin((x - z) * 0.83);

/** Grass tufts: everywhere there's ground (including the pipe forest), thinner in the woods, in loose clumps. */
export const GRASS: readonly Prop[] = scatter(1.35, 61, (x, z, i) => {
  const creek = streamSection(z);
  const fromBank = Math.abs(x - creek.x) - creek.halfWidth;
  if (fromBank < 1.05 || (Math.abs(z) < 4.4 && fromBank < 5.1)) return null;
  const patch = Math.max(0, Math.min(1, clump(x, z)));
  const softEdge = fromBank < 2.6 ? 0.46 + (fromBank - 1.05) * 0.31 : 1;
  const density = Math.min(0.47, (0.49 - woodland(x, z) * 0.15) * (0.36 + patch * 0.87)) * softEdge;
  if (!groundFree(x, z) || hash(i, 62) > density) return null;
  // taller tufts where the clump is thick
  return { x, z, scale: (0.48 + hash(i, 63) * 0.54 + patch * 0.23) * (fromBank < 2.6 ? 0.81 : 1), turn: hash(i, 64) * 6.28, tint: hash(i, 65) };
});

/** 0–1: how thickly flowers bloom here — in patches, in the open (where the woods thin out). */
export function bloom(x: number, z: number) {
  const patch = Math.sin(x * 0.21 + 0.4) * Math.cos(z * 0.19 + 1.7);
  return (patch > 0.35 ? 0.75 : 0.05) * (1 - woodland(x, z));
}

/** Each bed is planted in two colours (tints into the petal palette: pink/white, yellow/orange, lilac/blue). */
const BED_TINTS = [
  [0.05, 0.4],
  [0.2, 0.7],
  [0.55, 0.9],
];
export const BED_FLOWERS: readonly Prop[] = FLOWER_BEDS.flatMap((bed, b) => {
  const out: Prop[] = [];
  const STEP = 0.42;
  const tints = BED_TINTS[b % BED_TINTS.length];
  let i = b * 1000;
  for (let x = bed.x - bed.w / 2 + 0.35; x < bed.x + bed.w / 2 - 0.3; x += STEP) {
    for (let z = bed.z - bed.d / 2 + 0.3; z < bed.z + bed.d / 2 - 0.25; z += STEP) {
      i++;
      out.push({
        x: x + (hash(i, 77) - 0.5) * STEP * 0.8,
        z: z + (hash(i, 78) - 0.5) * STEP * 0.8,
        scale: 0.75 + hash(i, 79) * 0.45,
        turn: hash(i, 80) * 6.28,
        // drifts of one colour, then the other
        tint: tints[Math.sin(x * 1.3 + b) + (hash(i, 76) - 0.5) > 0 ? 0 : 1],
      });
    }
  }
  return out;
});

/** Wild flowers; each patch leans to one or two colours. */
export const WILD_FLOWERS: readonly Prop[] = scatter(1.6, 71, (x, z, i) => {
  if (!groundFree(x, z)) return null;
  if (hash(i, 72) > bloom(x, z)) return null;
  // a slow colour field per patch, with a few strays of any colour
  const hue = (Math.sin(x * 0.09 + 2.3) * Math.cos(z * 0.07 - 0.4) + 1) / 2;
  const tint = hash(i, 76) < 0.2 ? hash(i, 75) : (hue + (hash(i, 75) - 0.5) * 0.25 + 1) % 1;
  return { x, z, scale: 0.7 + hash(i, 73) * 0.6, turn: hash(i, 74) * 6.28, tint };
});

/** Every flower: the wild ones, then the plaza's beds. */
export const FLOWERS: readonly Prop[] = [...WILD_FLOWERS, ...BED_FLOWERS];

export const NATURE_SOLIDS: readonly Solid[] = [
  ...TREES.map((t): Solid => ({ foot: { shape: "circle", x: t.x, z: t.z, r: trunkRadius(t) }, cameraContactOnly: true, top: 6 * t.scale, bottom: -1 })),
  // small rocks you can step over; big ones you walk round
  ...ROCKS.filter((r) => r.scale > 0.45).map(
    (r): Solid => ({ foot: { shape: "circle", x: r.x, z: r.z, r: 0.75 * r.scale }, top: 0.8 * r.scale, bottom: -1, cameraFloor: 0 }),
  ),
];

/** Everything solid on the island (the musical zones, nature, the gated sky, and the dreaming statue's clearing), indexed for fast queries. */
export const ISLAND_TERRAIN = buildTerrain([...ISLAND_SOLIDS, ...NATURE_SOLIDS, ...SKY_SOLIDS, ...STATUE_SOLIDS, ...HALL_PIER_SOLIDS, ...HALL_TAILOR_SOLIDS, ...TRAIL_SOLIDS, ...SUMMIT_SOLIDS]);
