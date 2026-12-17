import { Box3, type Frustum, type Mesh, Vector3 } from "three";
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

export function waterInView(frustum: Pick<Frustum, "intersectsBox">, water?: ReflectionWater) {
  if (water !== "inland" && seaPatches.some((patch) => frustum.intersectsBox(patch))) return true;
  return water !== "sea" && inlandPatches.some((patch) => frustum.intersectsBox(patch));
}

// The sea is a single indexed PlaneGeometry rotated onto XZ. Each row of
// indices advances towards +Z. Clip whole rows, preserving the wave grid,
// its diagonals and the sampling used by fish, foam and floats.
const rowCount = SEA_MESH.depth / SEA_MESH.step;
const rowIndices = 6 * SEA_MESH.width / SEA_MESH.step;
const rows = Array.from({ length: rowCount }, (_, i) => {
  const z = i * SEA_MESH.step - halfZ;
  return bounds(-halfX, halfX, z, z + SEA_MESH.step);
});

export function visibleSeaRows(this: Mesh, frustum: Parameters<Mesh["intersectsFrustum"]>[0]) {
  if (!waterInView(frustum, "sea")) return false;
  let first = 0;
  while (first < rowCount && !frustum.intersectsBox(rows[first])) first++;
  if (first === rowCount) return false;
  let last = rowCount - 1;
  while (last > first && !frustum.intersectsBox(rows[last])) last--;
  this.geometry.setDrawRange(first * rowIndices, (last - first + 1) * rowIndices);
  return true;
}

/** Roughly 30 updates a second, with a small margin for the 60 Hz clock. */
export const MIRROR_INTERVAL = .032;

export function mirrorTick(now: number, last: number, visible: boolean, resized: boolean, still = false) {
  // Ripples keep animating each frame even when the blurred mirror is reused.
  return visible && (resized || now - last >= MIRROR_INTERVAL * (still ? 2 : 1));
}
