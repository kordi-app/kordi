import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { SPECIES } from "../../../lib/fishing-catalog";
import { buildFishModel } from "./specimen";

describe.each(SPECIES)("specimen %s", (fish) => {
  it("builds a centered, colored mesh for the catch and specimen views", () => {
    const model = buildFishModel(fish);
    try {
      model.computeBoundingBox();
      const center = model.boundingBox!.getCenter(new Vector3());
      const size = model.boundingBox!.getSize(new Vector3());
      const position = model.getAttribute("position");
      expect(center.length()).toBeLessThan(1e-6);
      expect([size.x, size.y, size.z].every((v) => Number.isFinite(v) && v > 0)).toBe(true);
      expect(model.getAttribute("color").count).toBe(position.count);
      expect(model.getAttribute("normal").count).toBe(position.count);
      expect(model.index!.count).toBeGreaterThan(0);
      expect(model.index!.count % 3).toBe(0);
      expect(model.index!.array.every((index) => index < position.count)).toBe(true);
    } finally {
      model.dispose();
    }
  });

  it("ships a WebP poster for use without WebGL", () => {
    const asset = new URL(`../../../../../../public/world/fish/${fish}.webp`, import.meta.url);
    const header = readFileSync(asset);
    expect(header.toString("ascii", 0, 4)).toBe("RIFF");
    expect(header.toString("ascii", 8, 12)).toBe("WEBP");
  });
});

it("preserves the distinct proportions of the manta, sunfish and oarfish", () => {
  const extent = (fish: "mantaRay" | "oceanSunfish" | "oarfish") => {
    const geometry = buildFishModel(fish);
    geometry.computeBoundingBox();
    const size = geometry.boundingBox!.getSize(new Vector3());
    geometry.dispose();
    return size;
  };
  const manta = extent("mantaRay");
  expect(manta.z).toBeGreaterThan(manta.x * 1.25);
  const sunfish = extent("oceanSunfish");
  expect(sunfish.y).toBeGreaterThan(sunfish.x * 1.4);
  const oarfish = extent("oarfish");
  expect(oarfish.x).toBeGreaterThan(oarfish.z * 7);
});
