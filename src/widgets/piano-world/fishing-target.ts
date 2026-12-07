/** World coordinates of the point where a cast should meet the water. */
export type CastTarget = { x: number; z: number };

export type CastAim = { turn: number; distance: number | null; height: number; usingBait?: boolean };
export const DEFAULT_CAST_AIM: CastAim = { turn: 0, distance: null, height: 1 };
export const CAST_DISTANCE = { min: 1.5, max: 9 };
export const CAST_HEIGHT = { min: 0.35, max: 2.25 };

export function aimedCast(origin: CastTarget, base: CastTarget, aim: CastAim): CastTarget {
  const dx = base.x - origin.x, dz = base.z - origin.z;
  const radians = Math.atan2(dx, dz) + aim.turn * Math.PI / 180;
  const distance = aim.distance ?? Math.hypot(dx, dz);
  return { x: origin.x + distance * Math.sin(radians), z: origin.z + distance * Math.cos(radians) };
}

export const castLift = (progress: number, height: number) => 4 * progress * (1 - progress) * height;
