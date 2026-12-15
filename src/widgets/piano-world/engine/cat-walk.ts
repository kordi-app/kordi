import { CASE_FRONT, CASE_H, SPAWN, WHITE_H, WHITE_L } from "./layout";

/**
 * The cat's secret. The dream sea's portal is always open on one spot of
 * meadow (regions.ts: an undrawn portal), but nothing shows where it is. The
 * only one who knows is the cat — pet it three times and it takes you there:
 * it wanders off the keys, out to the spot, sits there looking up at the sky a
 * while, and comes home. Walk up to where it sits and you're through.
 *
 * The walk is yours alone: it happens on your screen (the cat isn't shared),
 * so someone else beside you sees it stay on the keys.
 */

/** The spot: an unremarkable stretch of open meadow south of the keys (nothing tall between it and the camera, so you can see the cat sit) */
export const SECRET_SPOT = { x: -11, z: 30 };

/** Pet the cat this many times and it shows you the way */
export const PETS_TO_FOLLOW = 3;
/** Out at the spot, it sits this long before trotting home */
export const CAT_SIT_SECONDS = 60;
/** One full forepaw cycle in scripts/model-piano-cat.py, in model units. */
export const CAT_STRIDE = 0.84;
export const CAT_STROLL_SPEED = 0.94;
export const CAT_WALK_SPEED = 1.52;

/** Turn before setting off so the first steps don't slide sideways. */
export function steerCat(heading: number, desired: number, dt: number) {
  const angle = desired - heading;
  const delta = Math.atan2(Math.sin(angle), Math.cos(angle));
  return heading + Math.sign(delta) * Math.min(6 * dt, Math.abs(delta) * (1 - Math.exp(-14 * dt)));
}

/** Span the keyboard lip with the body as the front paws reach the ground. */
export function catFloor(z: number) {
  const edge = WHITE_L / 2;
  const t = Math.min(1, Math.max(0, (z - edge + 0.27) / (CASE_FRONT - edge + 0.70)));
  return (CASE_H + WHITE_H) * (1 - t * t * (3 - 2 * t));
}

/** Where it waits on the keys */
export const CAT_HOME = { x: SPAWN.x, z: 1.2 };

const tripSeconds = Math.hypot(SECRET_SPOT.x - CAT_HOME.x, SECRET_SPOT.z - CAT_HOME.z) / CAT_WALK_SPEED;

export type CatPlan = { kind: "home" } | { kind: "out"; x: number; z: number; sitting: boolean };

/** The whole walk: out, sitting, and back */
export const CAT_WALK_SECONDS = tripSeconds * 2 + CAT_SIT_SECONDS;

/**
 * Where the cat should be at `nowMs`, for a walk that set out at `walkedAt`
 * (null: no walk): at home on the keys (wandering as it likes), or out on its
 * walk — heading for the spot, sitting on it, or trotting back.
 */
export function catPlan(walkedAt: number | null, nowMs: number): CatPlan {
  if (walkedAt === null) return { kind: "home" };
  const t = (nowMs - walkedAt) / 1000;
  if (t < 0) return { kind: "home" };
  const sitUntil = tripSeconds + CAT_SIT_SECONDS;
  const along = (k: number) => ({
    x: CAT_HOME.x + (SECRET_SPOT.x - CAT_HOME.x) * k,
    z: CAT_HOME.z + (SECRET_SPOT.z - CAT_HOME.z) * k,
  });
  if (t < tripSeconds) return { kind: "out", ...along(t / tripSeconds), sitting: false };
  if (t < sitUntil) return { kind: "out", ...SECRET_SPOT, sitting: true };
  if (t < sitUntil + tripSeconds) return { kind: "out", ...along(1 - (t - sitUntil) / tripSeconds), sitting: false };
  return { kind: "home" };
}
