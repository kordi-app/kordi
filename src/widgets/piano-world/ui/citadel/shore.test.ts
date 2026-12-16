import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { wornRock } from "../worn-rock";
import { archStones } from "./craft";
import { reefs, shoreline, shoreSpan } from "./shore";
import { seaSurface } from "./tide";

describe("Windanchor shore", () => {
  it("bakes the skerries and the canal edge into the same shallow water field", () => {
    const size = 384, map = shoreline(size);
    try {
      const { data } = map.image;
      if (!data) throw new Error("Missing shoreline data");
      const pixel = (value: number) => Math.floor(size / 2 + value * size / shoreSpan);
      const sample = (x: number, z: number) => data[(pixel(z) * size + pixel(x)) * 2];
      expect(sample(19, 34)).toBeGreaterThan(sample(19, 37));
      expect(sample(19, 37)).toBeGreaterThan(sample(19, 41));
      for (const reef of reefs) expect(sample(reef.x, reef.z)).toBeGreaterThan(200);
      expect(sample(124, 124)).toBe(0);
    } finally {
      map.dispose();
    }
  });

  it("extends the ocean past the fog without tessellating the horizon", () => {
    for (const steps of [40, 72]) {
      const water = seaSurface(steps);
      water.computeBoundingBox();
      expect(water.boundingBox!.max.x).toBeGreaterThan(70 + 150);
      expect(water.boundingBox!.min.z).toBeLessThan(-70 - 150);
      expect(water.index!.count).toBe(6 * steps ** 2);
      water.dispose();
    }
  });

  it("closes each layer with outward normals at both levels of detail", () => {
    for (const [sides, ledges] of [[7, false], [11, false], [12, true], [16, true]] as const) {
      const rock = wornRock(13, sides, ledges);
      try {
        const position = rock.getAttribute("position");
        const normal = rock.getAttribute("normal");
        const p = new Vector3(), n = new Vector3();
        for (let i = 0; i < position.count; i++) {
          p.fromBufferAttribute(position, i);
          n.fromBufferAttribute(normal, i);
          expect(n.length()).toBeCloseTo(1);
          if (Math.abs(p.y) < .15) expect(n.x * p.x + n.z * p.z).toBeGreaterThan(0);
        }
        expect(rock.index!.count / 3).toBe(2 * (position.count - 2));
      } finally {
        rock.dispose();
      }
    }
  });

  it.each([1, 2])("keeps the arch opening clear with %i curve segments", (segments) => {
    const arch = archStones(segments);
    try {
      const points = arch.getAttribute("position");
      for (let i = 0; i < points.count; i++) {
        expect(points.getY(i)).toBeGreaterThanOrEqual(0);
        expect(Math.hypot(points.getX(i), points.getY(i))).toBeGreaterThan(.86);
      }
    } finally {
      arch.dispose();
    }
  });
});
