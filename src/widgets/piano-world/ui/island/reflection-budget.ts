import { Box3, type Frustum, Vector3 } from "three";
import { STREAM_SECTIONS } from "../../engine/island";
import { POOL, SEA, STREAM_LEVEL } from "../../engine/water";
import { SEA_MESH } from "./sea-surface";

const bounds = (x0: number, x1: number, z0: number, z1: number) =>
  new Box3(new Vector3(x0, -.7, z0), new Vector3(x1, .55, z1));

/** Keep only the coast and inland waters: a full ocean plane's own bounds include dry ground. */
const coastInset = SEA.halfX - SEA.radius;
const dryNorth = SEA.zMin + 2;
const drySouth = SEA.zMax - 2;
// A box stretching the full coastline can touch different frustum planes
// at opposite ends, triggering a complete mirror pass on dry land.
const halfX = SEA_MESH.width / 2, halfZ = SEA_MESH.depth / 2;
const seaPatches: Box3[] = [];
for (let z = dryNorth; z < drySouth; z += 12) {
  const end = Math.min(z + 12, drySouth);
  seaPatches.push(bounds(-halfX, -coastInset, z, end), bounds(coastInset, halfX, z, end));
}
for (let x = -halfX; x < halfX; x += 24) {
  const end = Math.min(x + 24, halfX);
  seaPatches.push(bounds(x, end, -halfZ, dryNorth), bounds(x, end, drySouth, halfZ));
}
const inlandPatches = [
  bounds(POOL.x - POOL.r - 2, POOL.x + POOL.r + 2, POOL.z - POOL.r - 2, POOL.z + POOL.r + 2),
];

for (let start = 0; start < STREAM_SECTIONS.length - 1; start += 6) {
  const section = STREAM_SECTIONS.slice(start, start + 7);
  const left = Math.min(...section.map((row) => row.x - row.halfWidth));
  const right = Math.max(...section.map((row) => row.x + row.halfWidth));
  // The stream is flat. Extra height on these bounds puts water in dry
  // shots where the camera can see over the bank but not down to the creek.
  inlandPatches.push(new Box3(
    new Vector3(left - .25, STREAM_LEVEL - .05, section[0].z - .25),
    new Vector3(right + .25, STREAM_LEVEL + .05, section[section.length - 1].z + .25),
  ));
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
