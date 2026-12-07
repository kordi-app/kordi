import { describe, expect, it } from "vitest";
import { isFishingWater } from "./engine/hall-shore";
import { shadowAtCell, shadowForCast, shadowOpacity, shadowsNear } from "./fishing-water";

describe("fishing habitats", () => {
  it("finds the fish in front of a selected spot but does not reward an empty splash", () => {
    const creek = isFishingWater.bind(null, true);
    expect(shadowForCast({ x: 51, z: 5 }, creek)?.x).toBeCloseTo(49.814705882);
    expect(creek({ x: 52, z: 3 })).toBe(true);
    expect(shadowForCast({ x: 52, z: 3 }, creek)).toBeUndefined();
    expect(shadowForCast({ x: 50, z: 6 }, () => false)).toBeUndefined();
  });

  it("leaves holes, varies each position and fades instead of switching at the range boundary", () => {
    const cells = Array.from({ length: 30 }, (_, x) => shadowAtCell(x, 18));
    expect(cells.some((cell) => !cell)).toBe(true);
    const offsets = cells.flatMap((cell, x) => cell ? [cell.x - x * 4] : []);
    expect(new Set(offsets).size).toBeGreaterThan(10);
    expect(shadowOpacity(8)).toBe(1);
    expect(shadowOpacity(11)).toBe(.5);
    expect(shadowOpacity(14)).toBe(0);
  });

  it("has no silhouettes on dry land, on the bridge, or outside the creek", () => {
    const creek = isFishingWater.bind(null, true);
    const schools = shadowsNear({ x: 49, z: 0 }, 12, creek);
    expect(schools.length).toBeGreaterThan(2);
    expect(schools.every(point => creek(point) && Math.abs(point.z) > 2.15)).toBe(true);
    expect(shadowsNear({ x: Infinity, z: 0 }, 12, creek)).toEqual([]);
  });
});
