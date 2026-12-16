import { InstancedMesh, Vector3 } from "three";
import { expect, it } from "vitest";
import { compassRose, planter } from "./craft";
import { Workshop } from "./workshop";

it("keeps a round, closed rim on the gate inlay and planter", () => {
  for (const shape of [compassRose(), planter()]) {
    try {
      const pos = shape.getAttribute("position");
      const angles = new Set<number>();
      shape.computeBoundingBox();
      const radius = shape.boundingBox!.max.x;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), z = pos.getZ(i);
        if (Math.abs(Math.hypot(x, z) - radius) < 1e-5) angles.add(Math.atan2(z, x));
      }
      const ordered = [...angles].sort((a, b) => a - b);
      expect(ordered.length).toBeGreaterThanOrEqual(48);
      ordered.push(ordered[0] + 2 * Math.PI);
      for (let i = 1; i < ordered.length; i++) expect(ordered[i] - ordered[i - 1]).toBeLessThan(.132);
      expect(shape.getAttribute("normal").array.every(Number.isFinite)).toBe(true);
    } finally {
      shape.dispose();
    }
  }
});

it("only draws detailed leaves nearby and keeps instance placement across the switch", () => {
  const b = new Workshop();
  b.spray(7, 16, 48, 1, "#ffa633", 0);
  b.spray(7, 54, 48, 1, "#ffa633", 0);
  const region = b.build();
  try {
    const [tree, garden] = region.group.children as InstancedMesh[];
    const detail = tree.geometry, matrix = tree.instanceMatrix;
    region.updateDetail(new Vector3(0, 16, 51));
    expect(tree.geometry).toBe(detail);
    expect(garden.geometry.index!.count).toBeLessThan(detail.index!.count);
    const coarse = garden.geometry;
    region.updateDetail(new Vector3(0, 54, 51));
    expect(tree.geometry).toBe(coarse);
    expect(garden.geometry).toBe(detail);
    expect(tree.instanceMatrix).toBe(matrix);
    region.updateDetail(new Vector3(0, 16, 51));
    expect(tree.geometry).toBe(detail);
  } finally {
    region.dispose();
  }
});
