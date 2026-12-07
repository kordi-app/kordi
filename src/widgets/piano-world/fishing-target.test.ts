import { expect, it } from "vitest";
import { aimedCast, castLift, DEFAULT_CAST_AIM } from "./fishing-target";

it("turns around the player's position and throws the selected distance", () => {
  const origin = { x: 8, z: 3 }, forward = { x: 8, z: 7 };
  expect(aimedCast(origin, forward, DEFAULT_CAST_AIM)).toEqual(forward);
  const right = aimedCast(origin, forward, { turn: 90, distance: 6, height: 2 });
  expect(right.x).toBeCloseTo(14);
  expect(right.z).toBeCloseTo(3);
});

it("changes the apex without moving the takeoff or landing point", () => {
  expect(castLift(0, 2)).toBe(0);
  expect(castLift(1, 2)).toBe(0);
  expect(castLift(.5, .5)).toBe(.5);
  expect(castLift(.5, 2)).toBe(2);
});
