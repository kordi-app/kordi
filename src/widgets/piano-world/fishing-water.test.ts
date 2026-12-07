import { describe, expect, it } from "vitest";
import { isFishingWater } from "./engine/hall-shore";
import { shadowForCast, shadowsNear } from "./fishing-water";

describe("fishing habitats", () => {
  it("finds the fish in front of a selected spot but does not reward an empty splash", () => {
    const creek = isFishingWater.bind(null, true);
    expect(shadowForCast({ x: 51, z: 5 }, creek)).toMatchObject({ x: 50, z: 6 });
    expect(creek({ x: 52, z: 4 })).toBe(true);
    expect(shadowForCast({ x: 52, z: 4 }, creek)).toBeUndefined();
    expect(shadowForCast({ x: 50, z: 6 }, () => false)).toBeUndefined();
  });

  it("has no silhouettes on dry land, on the bridge, or outside the creek", () => {
    const creek = isFishingWater.bind(null, true);
    const schools = shadowsNear({ x: 49, z: 0 }, 12, creek);
    expect(schools.length).toBeGreaterThan(2);
    expect(schools.every(point => creek(point) && Math.abs(point.z) > 2.15)).toBe(true);
    expect(shadowsNear({ x: Infinity, z: 0 }, 12, creek)).toEqual([]);
  });
});
