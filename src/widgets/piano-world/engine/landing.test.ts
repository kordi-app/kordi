import { expect, it } from "vitest";
import { advanceLanding, landingImpulse } from "./landing";
import { HARD_LANDING, JUMP_SPEED } from "./physics";

function compression(impact: number, dt: number, frames: number) {
  const motion = { land: 0 };
  let velocity = landingImpulse(impact);
  for (let i = 0; i < frames; i++) velocity = advanceLanding(motion, velocity, dt);
  return motion.land;
}

it("compresses after contact even on short hops, then settles back to neutral", () => {
  const soft = HARD_LANDING * 0.7;
  const peak = compression(soft, 1 / 60, 3);
  expect(compression(soft, 1 / 60, 0)).toBe(0);
  expect(compression(soft, 1 / 60, 1)).toBeLessThan(peak);
  expect(peak).toBeGreaterThan(0);
  expect(peak).toBeLessThan(compression(JUMP_SPEED, 1 / 60, 3));
  expect(compression(JUMP_SPEED, 1 / 60, 30)).toBeLessThan(0.005);
});

it("samples the same pose across frame rates and when scrubbing directly to a frame", () => {
  const pose = compression(JUMP_SPEED, 0.1, 1);
  for (const fps of [30, 60, 120]) expect(compression(JUMP_SPEED, 1 / fps, fps / 10)).toBeCloseTo(pose, 10);
});
