import { JUMP_SPEED } from "./physics";

// A critically damped response peaks 55 ms after contact and settles without bouncing.
const RATE = 18;

export function landingImpulse(impact: number) {
  return Math.min(0.8, 0.5 * (impact / JUMP_SPEED) ** 2) * RATE * Math.E;
}

/** Exact spring step, so slow frames keep the same contact and recovery timing. */
export function advanceLanding(motion: { land: number }, velocity: number, dt: number) {
  const slope = velocity + RATE * motion.land;
  const decay = Math.exp(-RATE * dt);
  motion.land = (motion.land + slope * dt) * decay;
  return (velocity - RATE * slope * dt) * decay;
}
