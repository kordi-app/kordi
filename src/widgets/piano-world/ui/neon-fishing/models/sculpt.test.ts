import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { FishSculpt, sampleBodyRing, type Point, type Ring } from "./sculpt";

describe("fish sculpt detail", () => {
  it("smoothly joins body stations without changing the authored outline", () => {
    const rings: Ring[] = [
      [0, 0, .07, .05],
      [.27, -.015, .36, .21],
      [.94, .048, .51, .4],
      [1.16, 0, .12, .08],
    ];
    const epsilon = 1e-5;
    for (const [x, y, ry, rz] of rings) {
      const section = sampleBodyRing(rings, x);
      expect(section.slice(0, 4)).toEqual([x, y, ry, rz]);
    }
    const [, , left] = sampleBodyRing(rings, .27 - epsilon);
    const [, , right] = sampleBodyRing(rings, .27 + epsilon);
    expect((.36 - left) / epsilon).toBeCloseTo((right - .36) / epsilon, 3);

    for (let i = 1; i < rings.length; i++) {
      const from = rings[i - 1], to = rings[i];
      for (let j = 0; j <= 20; j++) {
        const [, , height, breadth] = sampleBodyRing(rings, from[0] + (to[0] - from[0]) * (j / 20));
        expect(height).toBeGreaterThanOrEqual(Math.min(from[2], to[2]));
        expect(height).toBeLessThanOrEqual(Math.max(from[2], to[2]));
        expect(breadth).toBeGreaterThanOrEqual(Math.min(from[3], to[3]));
        expect(breadth).toBeLessThanOrEqual(Math.max(from[3], to[3]));
      }
    }
  });

  it("follows a curved barbel through each knot and closes the final ring", () => {
    const sculpt = new FishSculpt();
    const knots: Point[] = [[0, 0, 0], [.1, -.03, .06], [.02, -.1, .13]];
    const sides = 6;
    sculpt.tube(knots, [.009, .006, .001], "#634d32", sides);
    const mesh = sculpt.finish();
    try {
      const pos = mesh.getAttribute("position");
      const centers: Vector3[] = [];
      for (let i = 0; i < pos.count; i += sides) {
        const center = new Vector3();
        for (let j = 0; j < sides; j++) center.add(new Vector3().fromBufferAttribute(pos, i + j));
        centers.push(center.divideScalar(sides));
      }
      expect(centers.length).toBeGreaterThan(knots.length);
      for (const p of knots) expect(centers.some(c => c.distanceTo(new Vector3(...p)) < 1e-6)).toBe(true);
      const cap = mesh.index!.array.slice(-3);
      expect(cap.every(i => i >= pos.count - sides)).toBe(true);
    } finally {
      mesh.dispose();
    }
  });

  it("rounds a forked fin while keeping the pointed lobes and notch at the rim", () => {
    const outline: Point[] = [
      [0, -.06, 0], [-.41, -.25, 0], [-.26, 0, 0],
      [-.42, .25, 0], [0, .06, 0],
    ];
    const sculpt = new FishSculpt();
    sculpt.fin(outline, "#658493", .024, "#c3d6d9");
    const fin = sculpt.finish();
    try {
      const positions = fin.getAttribute("position");
      const index = fin.getIndex()!;
      const count = positions.count / 5;
      expect(count).toBeGreaterThan(outline.length);
      const v0 = new Vector3(), v1 = new Vector3(), v2 = new Vector3();
      for (let i = 0; i < outline.length; i++) {
        const corner = new Vector3(...outline[i]);
        let distance = Infinity;
        for (let j = 0; j < count; j++) {
          v0.fromBufferAttribute(positions, count * 2 + j);
          distance = Math.min(distance, v0.distanceTo(corner));
        }
        expect(distance).toBeLessThan(.025);
        expect(distance).toBeGreaterThan(0);
      }
      for (let i = 0; i < index.count; i += 3) {
        v0.fromBufferAttribute(positions, index.getX(i));
        v1.fromBufferAttribute(positions, index.getX(i + 1));
        v2.fromBufferAttribute(positions, index.getX(i + 2));
        expect(v1.sub(v0).cross(v2.sub(v0)).lengthSq()).toBeGreaterThan(1e-12);
      }
    } finally {
      fin.dispose();
    }
  });
});
