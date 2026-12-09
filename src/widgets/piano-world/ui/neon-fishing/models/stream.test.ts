import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { FISH_BY_SITE } from "../../../lib/neon-fishing";
import { buildFishModel } from "./specimen";

describe.each(FISH_BY_SITE.stream)("stream specimen %s", (fish) => {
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
