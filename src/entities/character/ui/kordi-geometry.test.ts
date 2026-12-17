import { expect, it } from "vitest";
import { makeArm, makeBody, makeFoot } from "./kordi-geometry";

it("keeps remote faces, sleeves and feet aligned while reducing the number of triangles", () => {
  for (const shape of [makeBody, makeArm, makeFoot]) {
    const full = shape();
    const far = shape(true);
    full.computeBoundingBox();
    far.computeBoundingBox();
    expect(far.boundingBox!.min.distanceTo(full.boundingBox!.min)).toBeLessThan(.006);
    expect(far.boundingBox!.max.distanceTo(full.boundingBox!.max)).toBeLessThan(.006);
    expect(far.index!.count).toBeLessThan(full.index!.count / 3);
    expect(far.attributes.color.count).toBe(far.attributes.position.count);
    expect(far.attributes.normal.count).toBe(far.attributes.position.count);
  }
});
