import type { CastTarget } from "./fishing-target";
import { seasonalFishAt, type Fish, type FishingSite } from "./lib/fishing-catalog";

export type FishShadow = CastTarget & { facing: number; size: number; cellX: number; cellZ: number; key: string };
export const SHADOW_SPACING = 4;
export const SHADOW_COOLDOWN_MS = 48_000;
export const schoolTime = (at: number) => Math.floor(at / 3_600_000) * 3_600_000;

function mixSeed(seed: number) {
  const mixed = Math.imul(seed ^ (seed >>> 16), 0x7feb352d);
  return (mixed ^ (mixed >>> 15)) >>> 0;
}

/** An hourly school, not another dice roll on reel. Mirrors HarborSchools on the API. */
export function shadowSpecies(site: FishingSite, shadow: Pick<FishShadow, "cellX" | "cellZ">, at: number): Fish {
  const salt = site === "front" ? 0x27d4eb2d : site === "north" ? 0x165667b1 : 0x85ebca77;
  const roll = mixSeed(Math.imul(shadow.cellX, 0x632be5ab) ^ Math.imul(shadow.cellZ, 0x9e3779b1)
    ^ Math.imul(Math.floor(at / 3_600_000), 0x94d049bb) ^ salt) / 0x1_0000_0000;
  return seasonalFishAt(site, roll, schoolTime(at));
}

export function shadowCell(key: string) {
  const [cellX, cellZ] = key.split(":").map(Number);
  return { cellX, cellZ };
}

/** A bait visitor gets its own stable silhouette even if the local school was empty. */
export function baitSpecies(site: FishingSite, target: CastTarget, at: number): Fish {
  return shadowSpecies(site, {
    cellX: Math.floor(target.x / SHADOW_SPACING) + 7919,
    cellZ: Math.floor(target.z / SHADOW_SPACING) + 104729,
  }, at);
}

/** Silhouettes hint at species without spelling out the answer. Scale is in marker mesh units. */
export const SHADOW_PROFILES: Readonly<Record<Fish, readonly [shape: number, scale: number]>> = {
  smelt: [1, .77], wrasse: [0, 1.0], amberjack: [1, 1.24], cod: [0, 1.18], halibut: [3, 1.29],
  wolffish: [1, 1.33], herring: [1, .87], rockfish: [2, 1.04], dogfish: [2, 1.48], monkfish: [0, 1.52],
  clownfish: [0, .79], butterflyfish: [0, .98], seahorse: [4, .79], lionfish: [2, 1.18], stingray: [3, 1.51],
  pufferfish: [0, 1.18], flyingfish: [3, 1.02], needlefish: [1, 1.16], parrotfish: [0, 1.35], blueTang: [0, 1.12],
  minnow: [1, .70], trout: [1, 1.27], crayfish: [5, .88],
};

/** The lattice is just an index. A stable seed scatters the fish within it and leaves holes. */
export function shadowAtCell(x: number, z: number): FishShadow | null {
  const seed = mixSeed(Math.imul(x, 0x9e3779b1) ^ Math.imul(z, 0x85ebca77));
  if ((seed & 255) < 42) return null;
  const offset = (shift: number) => (((seed >>> shift) & 255) / 255 - .5) * 2.7;
  return {
    x: x * SHADOW_SPACING + 2 + offset(8),
    z: z * SHADOW_SPACING + 2 + offset(16),
    facing: ((seed >>> 24) & 31) * Math.PI / 16,
    size: .72 + ((seed >>> 29) & 7) * .095,
    key: `${x}:${z}`, cellX: x, cellZ: z,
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

export function shadowForCast(point: CastTarget, water: (p: CastTarget) => boolean, options?: {
  bait?: boolean; shy?: Readonly<Record<string, number>>; now?: number;
}) {
  return shadowsNear(point, options?.bait ? 3.35 : 2.55, water)
    .filter(shadow => (options?.shy?.[shadow.key] ?? -Infinity) <= (options?.now ?? 0))
    .map(shadow => {
      const dx = point.x - shadow.x, dz = point.z - shadow.z;
      const reach = Math.hypot(dx, dz);
      const forward = dx * Math.sin(shadow.facing) + dz * Math.cos(shadow.facing);
      return { shadow, reach, sees: options?.bait || reach <= 0.56 || forward >= Math.max(0.10, reach * .20) };
    })
    .filter(candidate => candidate.sees)
    .sort((a, b) => a.reach - b.reach)[0]?.shadow;
}
