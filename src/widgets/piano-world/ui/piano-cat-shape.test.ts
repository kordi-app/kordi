import { describe, expect, it } from "vitest";
import { Vector2 } from "three";
import { catBody, catEar, catTail, sampleCatPaw } from "./piano-cat-shape";

describe("piano cat sculpture and gait", () => {
  it("builds a closed-looking volume with outward-facing normals and thick, raised ears", () => {
    const body = catBody(), ear = catEar(), tail = catTail();
    try {
      body.computeBoundingBox();
      ear.computeBoundingBox();
      tail.computeBoundingBox();
      const box = body.boundingBox!;
      expect(box.max.x - box.min.x).toBeGreaterThan(0.48);
      expect(box.max.y - box.min.y).toBeGreaterThan(0.42);
      expect(body.attributes.normal.getY(12 * 40)).toBeGreaterThan(0.8);
      expect(ear.boundingBox!.max.z - ear.boundingBox!.min.z).toBeGreaterThan(0.06);
      expect(tail.boundingBox!.max.y).toBeGreaterThan(0.55);
    } finally {
      body.dispose();
      ear.dispose();
      tail.dispose();
    }
  });

  it("keeps the paw on the ground in stance, lifts it in swing and returns it without teleporting", () => {
    const paw = new Vector2();
    const a = sampleCatPaw(0.0, 0, paw).clone();
    const b = sampleCatPaw(0.4, 0, paw).clone();
    expect(a.y).toBe(0);
    expect(b.y).toBe(0);
    expect(b.x).toBeLessThan(a.x);
    expect(sampleCatPaw(0.82, 0, paw).y).toBeCloseTo(0.078, 2);
    expect(sampleCatPaw(0.99999, 0, paw).distanceTo(a)).toBeLessThan(0.0001);
  });
});
