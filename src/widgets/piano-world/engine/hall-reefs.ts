import type { CastTarget } from "../fishing-target";
import { HALL_FRONT_PIER } from "./hall-pier";
import { SEA } from "./water";

/** The authored reefs' positions and solid cores. The client also checks their irregular outlines. */
export const PIANO_REEFS = [
  { part: "Piano_Reef_Ridge", offsetX: -19.4, fromShore: 3.25, yaw: .23, scale: 1.16, coreX: 2.7, coreZ: 1.25 },
  { part: "Piano_Reef_Cleft", offsetX: 17.6, fromShore: 3.85, yaw: -.46, scale: 1.23, coreX: 2.45, coreZ: 1.27 },
] as const;

export function reefPose(reef: typeof PIANO_REEFS[number]) {
  return {
    x: HALL_FRONT_PIER.x + reef.offsetX, y: SEA.level - .09, z: SEA.zMax + reef.fromShore,
    yaw: reef.yaw, sx: reef.scale, sy: reef.scale, sz: reef.scale,
  };
}

const cores = PIANO_REEFS.map((reef) => ({
  ...reefPose(reef), coreX: reef.coreX, coreZ: reef.coreZ, cos: Math.cos(reef.yaw), sin: Math.sin(reef.yaw),
}));

/** A bounding circle is conservative even at the tips of the rotated reef. */
export function nearFishingReef(point: CastTarget, radius: number) {
  return cores.some(({ x, z, coreX, coreZ }) =>
    (point.x - x) ** 2 + (point.z - z) ** 2 <= (Math.max(coreX, coreZ) + radius) ** 2);
}

/** Mirrors HallFishingWater on the API. Only the solid cores belong in the shared rule. */
export function onFishingReef(point: CastTarget, margin = 0) {
  return cores.some(({ x, z, coreX, coreZ, cos, sin }) => {
    const dx = point.x - x, dz = point.z - z;
    return ((dx * cos - dz * sin) / (coreX + margin)) ** 2 + ((dx * sin + dz * cos) / (coreZ + margin)) ** 2 <= 1;
  });
}
