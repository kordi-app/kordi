import { InstancedMesh, Vector3 } from "three";
import { expect, it } from "vitest";
import { cask, compassRose, planter, spool } from "./craft";
import { sailcloth } from "./sailcloth";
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

it("keeps the spar, flagstaff and walkable canopy still while their free edges move", () => {
  for (const kind of ["hanging", "sail", "pennant", "awning"] as const) {
    for (const far of [false, true]) {
      const cloth = sailcloth(kind, far);
      try {
        const { position, wind, normal } = cloth.attributes;
        const stride = cloth.parameters.widthSegments + 1;
        expect(normal.array.every(Number.isFinite)).toBe(true);
        let moving = 0;
        for (let i = 0; i < position.count; i++) {
          const fixed = kind === "pennant" ? i % stride === 0 : i < stride;
          if (fixed) expect(wind.getY(i)).toBe(0);
          if (kind === "awning" && position.getZ(i) <= .47) {
            expect(position.getY(i)).toBe(0);
            expect(wind.getY(i)).toBe(0);
          }
          if (wind.getY(i) > 0) moving++;
        }
        expect(moving).toBeGreaterThan(0);
        cloth.computeBoundingBox();
        expect(cloth.boundingBox!.max.z - cloth.boundingBox!.min.z).toBeGreaterThan(.08);
      } finally {
        cloth.dispose();
      }
    }
  }
});

it("keeps folds and torn edges aligned when changing sail detail", () => {
  for (const cut of ["main", "fore", "aft"] as const) {
    const near = sailcloth("sail", false, cut);
    const far = sailcloth("sail", true, cut);
    try {
      const { widthSegments, heightSegments } = far.parameters;
      for (let y = 0; y <= heightSegments; y++) {
        for (let x = 0; x <= widthSegments; x++) {
          const i = y * (widthSegments + 1) + x;
          const j = 2 * y * (near.parameters.widthSegments + 1) + x * 2;
          for (const attr of ["position", "wind"]) {
            const close = new Vector3().fromBufferAttribute(near.attributes[attr], j);
            expect(new Vector3().fromBufferAttribute(far.attributes[attr], i)).toEqual(close);
          }
        }
      }
    } finally {
      near.dispose();
      far.dispose();
    }
  }
});

it("simplifies the hoops and windings without changing the height of the props", () => {
  for (const make of [cask, spool]) {
    const near = make(), far = make(12);
    try {
      near.computeBoundingBox();
      far.computeBoundingBox();
      expect(far.index!.count).toBeLessThan(near.index!.count);
      expect(far.boundingBox!.min.y).toBe(0);
      expect(far.boundingBox!.max.y).toBeCloseTo(near.boundingBox!.max.y);
    } finally {
      near.dispose();
      far.dispose();
    }
  }
});
