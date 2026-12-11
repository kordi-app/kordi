import { Box3, type Frustum, Vector3 } from "three";
import { STREAM_SECTIONS } from "../../engine/island";
import { POOL, SEA } from "../../engine/water";

const bounds = (x0: number, x1: number, z0: number, z1: number) =>
  new Box3(new Vector3(x0, -.7, z0), new Vector3(x1, .55, z1));

/** Keep only the coast and inland waters: a full ocean plane's own bounds include dry ground. */
const coastInset = SEA.halfX - SEA.radius;
const dryNorth = SEA.zMin + 2;
const drySouth = SEA.zMax - 2;
const seaPatches = [
  bounds(-350, 350, -300, dryNorth), bounds(-350, 350, drySouth, 300),
  bounds(-350, -coastInset, dryNorth, drySouth), bounds(coastInset, 350, dryNorth, drySouth),
];
const inlandPatches = [
  bounds(POOL.x - POOL.r - 2, POOL.x + POOL.r + 2, POOL.z - POOL.r - 2, POOL.z + POOL.r + 2),
];

for (let start = 0; start < STREAM_SECTIONS.length - 1; start += 24) {
  const section = STREAM_SECTIONS.slice(start, start + 25);
  const left = Math.min(...section.map((row) => row.x - row.halfWidth));
  const right = Math.max(...section.map((row) => row.x + row.halfWidth));
  inlandPatches.push(bounds(left - 1, right + 1, section[0].z - 1, section[section.length - 1].z + 1));
}

export type ReflectionWater = "sea" | "inland";
export const REFLECTION_WATERS = ["sea", "inland"] as const;

export function waterInView(frustum: Frustum, water?: ReflectionWater) {
  if (water !== "inland" && seaPatches.some((patch) => frustum.intersectsBox(patch))) return true;
  return water !== "sea" && inlandPatches.some((patch) => frustum.intersectsBox(patch));
}

/** Roughly 30 updates a second, with a small margin for the 60 Hz clock. */
export const MIRROR_INTERVAL = .032;

export function mirrorTick(now: number, last: number, visible: boolean, resized: boolean) {
  return visible && (resized || now - last >= MIRROR_INTERVAL);
}
