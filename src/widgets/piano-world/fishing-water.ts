import type { CastTarget } from "./fishing-target";

export type FishingWater = "front" | "north" | "stream";
export type FishShadow = CastTarget & { facing: number; size: number };
export const SHADOW_SPACING = 4;

/** The lattice is just an index. A stable seed scatters the fish within it and leaves holes. */
export function shadowAtCell(x: number, z: number): FishShadow | null {
  let seed = Math.imul(x, 0x9e3779b1) ^ Math.imul(z, 0x85ebca77);
  seed = Math.imul(seed ^ (seed >>> 16), 0x7feb352d);
  seed = (seed ^ (seed >>> 15)) >>> 0;
  if ((seed & 255) < 42) return null;
  const offset = (shift: number) => (((seed >>> shift) & 255) / 255 - .5) * 2.7;
  return {
    x: x * SHADOW_SPACING + 2 + offset(8),
    z: z * SHADOW_SPACING + 2 + offset(16),
    facing: ((seed >>> 24) & 31) * Math.PI / 16,
    size: .72 + ((seed >>> 29) & 7) * .095,
  };
}

export function shadowsNear(point: CastTarget, distance: number, water: (p: CastTarget) => boolean) {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.z) || !Number.isFinite(distance) || distance < 0 || distance > 16
    || Math.abs(point.x) > 500 || Math.abs(point.z) > 500) return [];
  const shadows: FishShadow[] = [];
  for (let x = Math.floor((point.x - distance) / SHADOW_SPACING); x <= Math.floor((point.x + distance) / SHADOW_SPACING); x++) {
    for (let z = Math.floor((point.z - distance) / SHADOW_SPACING); z <= Math.floor((point.z + distance) / SHADOW_SPACING); z++) {
      const shadow = shadowAtCell(x, z);
      if (shadow && Math.hypot(shadow.x - point.x, shadow.z - point.z) <= distance && water(shadow)) shadows.push(shadow);
    }
  }
  return shadows;
}

/** Fish fade entirely before a far-away cell leaves the renderer's cache. */
export function shadowOpacity(distance: number) {
  const t = Math.min(1, Math.max(0, (distance - 8) / 6));
  return 1 - t * t * (3 - 2 * t);
}

export function shadowForCast(point: CastTarget, water: (p: CastTarget) => boolean) {
  return shadowsNear(point, 2.55, water)
    .map(shadow => {
      const dx = point.x - shadow.x, dz = point.z - shadow.z;
      const reach = Math.hypot(dx, dz);
      const forward = dx * Math.sin(shadow.facing) + dz * Math.cos(shadow.facing);
      return { shadow, reach, sees: reach <= 1.65 || forward > 0.1 };
    })
    .filter(candidate => candidate.sees)
    .sort((a, b) => a.reach - b.reach)[0]?.shadow;
}
