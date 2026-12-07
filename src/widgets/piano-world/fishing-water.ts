import type { CastTarget } from "./fishing-target";

export type FishingWater = "front" | "north" | "stream";
export type FishShadow = CastTarget & { facing: number; size: number };
export const SHADOW_SPACING = 4;

/** Stable across clients and the account server; idle swimming stays inside this territory. */
export function shadowAtCell(x: number, z: number): FishShadow {
  const pattern = ((x * 17 + z * 31) % 8 + 8) % 8;
  return { x: x * 4 + 2, z: z * 4 + 2, facing: pattern * Math.PI / 4, size: 0.75 + (pattern % 4) * 0.19 };
}

export function shadowsNear(point: CastTarget, distance: number, water: (p: CastTarget) => boolean) {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.z) || !Number.isFinite(distance) || distance < 0 || distance > 16
    || Math.abs(point.x) > 500 || Math.abs(point.z) > 500) return [];
  const shadows: FishShadow[] = [];
  for (let x = Math.floor((point.x - distance) / 4); x <= Math.floor((point.x + distance) / 4); x++) {
    for (let z = Math.floor((point.z - distance) / 4); z <= Math.floor((point.z + distance) / 4); z++) {
      const shadow = shadowAtCell(x, z);
      if (Math.hypot(shadow.x - point.x, shadow.z - point.z) <= distance && water(shadow)) shadows.push(shadow);
    }
  }
  return shadows;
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
