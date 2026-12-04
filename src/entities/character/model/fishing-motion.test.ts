import { expect, it } from "vitest";
import { rodPose, type FishingMotion } from "./fishing-motion";

const cast: FishingMotion = {
  castAt: 10000,
  biteAt: 12200,
  endAt: 14000,
  reelAt: 0,
  caught: false,
  distance: 2.875,
  waterY: -0.19,
  reduced: false,
};

it("lands before the bite and follows the actual bite window", () => {
  expect(rodPose(cast, 10100).progress).toBe(0);
  expect(rodPose(cast, 10500).progress).toBeGreaterThan(0);
  expect(rodPose(cast, 11100).progress).toBe(1);
  expect(rodPose(cast, 12199).biting).toBe(false);
  expect(rodPose(cast, 12200).biting).toBe(true);
  expect(rodPose(cast, 14001).biting).toBe(false);
});

it("an early reel cannot teleport a still-airborne float to the water", () => {
  const early = { ...cast, reelAt: 10400 };
  expect(rodPose(early, 10400).progress).toBeCloseTo(rodPose(cast, 10400).progress);
  expect(rodPose(early, 10800).progress).toBeLessThan(rodPose(early, 10400).progress);
  expect(rodPose(early, 12500).biting).toBe(false);
});

it("reduced motion maintains the line and bite timing while avoiding the rod swing", () => {
  expect(rodPose(cast, 10350, true).lift).toBe(0);
  expect(rodPose(cast, 12200, true).biting).toBe(true);
  const reel = { ...cast, reelAt: 12300, caught: true };
  expect(rodPose(reel, 13000, true).progress).toBe(0);
  expect(rodPose(reel, 13400, true).pulling).toBe(false);
});
