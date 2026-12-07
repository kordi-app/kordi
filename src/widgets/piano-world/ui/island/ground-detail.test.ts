import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { cascadeProfile } from "./cascade-shape";
import { grassTuft, shrubSprigs } from "./ground-plants";
import { weatheredStone } from "./weathered-stone";

describe("Hall ground details", () => {
  it("keeps open silhouettes, rooted bases and fewer triangles at lower quality", () => {
    for (const plant of [grassTuft, shrubSprigs]) {
      const detailed = plant(true), light = plant(false);
      expect(light.index!.count).toBeLessThan(detailed.index!.count);
      expect(detailed.getAttribute("color").count).toBe(detailed.getAttribute("position").count);
      light.computeBoundingBox();
      detailed.computeBoundingBox();
      expect(light.boundingBox!.min.y).toBeLessThan(0);
      expect(detailed.boundingBox!.min.y).toBeLessThan(0);
      expect(detailed.boundingBox!.max.y).toBeGreaterThan(0.42);
      expect(light.boundingBox!.max.y).toBeCloseTo(detailed.boundingBox!.max.y, 0);
      detailed.dispose();
      light.dispose();
    }
  });

  it("gives the stones a buried base, outward faces and a darker wet stratum", () => {
    const dry = weatheredStone(3), wet = weatheredStone(3, true);
    wet.computeBoundingBox();
    expect(wet.boundingBox!.min.y).toBeLessThan(-0.55);
    expect(wet.boundingBox!.max.y).toBeGreaterThan(0.70);
    const point = new Vector3().fromBufferAttribute(wet.getAttribute("position"), 0);
    const normal = new Vector3().fromBufferAttribute(wet.getAttribute("normal"), 0);
    expect(normal.dot(new Vector3(point.x, 0, point.z))).toBeGreaterThan(0);
    expect(wet.getAttribute("color").getY(1)).toBeLessThan(dry.getAttribute("color").getY(1));
    wet.dispose();
    dry.dispose();
  });

  it("rolls forward over the lip and widens toward the splash line", () => {
    expect(cascadeProfile(0).forward).toBeCloseTo(0.05);
    expect(cascadeProfile(0.16).forward).toBeGreaterThan(0.40);
    expect(cascadeProfile(1).forward).toBeGreaterThan(1);
    expect(cascadeProfile(1).width).toBeGreaterThan(cascadeProfile(0).width);
  });
});
