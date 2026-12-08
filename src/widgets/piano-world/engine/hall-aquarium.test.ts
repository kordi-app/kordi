import { describe, expect, it } from "vitest";
import { aquariumSafeFlightRange, HALL_AQUARIUM } from "./hall-aquarium";

describe("aquarium clearance for flying insects", () => {
  const { x, z, width, depth } = HALL_AQUARIUM;
  it("keeps emitters inside the exhibit and close to the glass from spawning", () => {
    expect(aquariumSafeFlightRange(x, z, 2, .4)).toBe(0);
    expect(aquariumSafeFlightRange(x + width / 2 + .4, z, 2, .4)).toBe(0);
  });

  it("keeps wings outside throughout the entire orbit but doesn't shrink distant paths", () => {
    const gap = 1.65;
    const wing = .4;
    const range = aquariumSafeFlightRange(x, z + depth / 2 + .14 + gap, 2.8, wing);
    expect(range).toBeGreaterThan(.3);
    expect(range * 1.5 * Math.SQRT2 + wing).toBeLessThan(gap);
    expect(aquariumSafeFlightRange(x + 12, z, 2.8, wing)).toBe(2.8);
  });
});
