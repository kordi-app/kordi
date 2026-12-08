import { HALL_FRONT_PIER } from "../../engine/hall-pier";
import { hash, ISLAND_BOUNDS } from "../../engine/island";
import { SEA, seaDistance } from "../../engine/water";
import { quality } from "../quality";
import { PIANO_SURFROCK_PARTS, type HallFallsMeshes } from "./hall-falls-assets";

export type CoastRock = { seed: number; x: number; y: number; z: number; size: number };
export const COAST_ROCK_STRIDE = quality.tier === "minimal" ? 3 : 1;

export const COAST_ROCKS: readonly { scatter: number; large: CoastRock; small: CoastRock }[] = (() => {
  const span = ISLAND_BOUNDS.x + 30;
  const z0 = ISLAND_BOUNDS.zMin - 30;
  const depth = ISLAND_BOUNDS.zMax + 30 - z0;
  const rocks = [];
  for (let seed = 0; seed < 12000; seed++) {
    if (hash(seed, 343) >= 0.022) continue;
    const x = (hash(seed, 341) * 2 - 1) * span;
    const z = z0 + hash(seed, 342) * depth;
    const water = seaDistance(x, z);
    if (water <= 1.2 || water >= 13) continue;
    const size = 0.6 + hash(seed, 349) * 1.3;
    rocks.push({ scatter: seed,
      large: { seed, x, y: -0.45, z, size },
      small: { seed: seed + 7, x: x + size * 0.9, y: -0.5, z: z + size * 0.5, size: size * 0.5 },
    });
  }
  return rocks;
})();

export const PIANO_REEFS = [
  { part: "Piano_Reef_Ridge", offsetX: -19.4, fromShore: 3.25, yaw: 0.23, scale: 1.16 },
  { part: "Piano_Reef_Cleft", offsetX: 17.6, fromShore: 3.85, yaw: -0.46, scale: 1.23 },
] as const;

export function atPianoShore(rock: CoastRock) {
  return rock.z > SEA.zMax && Math.abs(rock.x - HALL_FRONT_PIER.x) < 26;
}

export function shoreRockPose({ seed, x, y, z, size }: CoastRock) {
  return {
    x, y: y + size * 0.12, z, yaw: hash(seed, 304) * 6.28,
    sx: (1 + hash(seed, 301) * 0.4) * size,
    sy: (0.5 + hash(seed, 302) * 0.25) * size,
    sz: (0.85 + hash(seed, 303) * 0.3) * size,
  };
}

export function shoreRockModel(rock: CoastRock, models: HallFallsMeshes) {
  return atPianoShore(rock)
    ? models[PIANO_SURFROCK_PARTS[Math.floor(hash(rock.seed, 549) * PIANO_SURFROCK_PARTS.length)]]
    : models.Coast_Surfrock;
}

export function reefPose(reef: (typeof PIANO_REEFS)[number]) {
  return { x: HALL_FRONT_PIER.x + reef.offsetX, y: SEA.level - 0.09, z: SEA.zMax + reef.fromShore,
    yaw: reef.yaw, sx: reef.scale, sy: reef.scale, sz: reef.scale };
}
