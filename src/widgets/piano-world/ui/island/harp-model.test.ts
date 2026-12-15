import { Matrix4, Vector3 } from "three";
import { expect, it } from "vitest";
import { HARP_STRINGS } from "../../engine/island";
import { buildHarpStrings, HARP_STRING_BASE, harpStringLength } from "./harp-model";

it("fits the instanced strings to the neck without moving the playable notes", () => {
  const strings = buildHarpStrings();
  const { mesh } = strings;
  expect(mesh.count).toBe(HARP_STRINGS.length);
  HARP_STRINGS.forEach(({ x }, i) => {
    const matrix = new Matrix4();
    mesh.getMatrixAt(i, matrix);
    const base = new Vector3(0, -.5, 0).applyMatrix4(matrix);
    const tip = new Vector3(0, .5, 0).applyMatrix4(matrix);
    expect(base.x).toBeCloseTo(x, 5);
    expect(base.y).toBeCloseTo(HARP_STRING_BASE, 5);
    expect(tip.y).toBeCloseTo(HARP_STRING_BASE + harpStringLength(x), 5);
  });
  strings.dispose();
});

it("lets each pluck fade independently and stops uploading at rest", () => {
  const strings = buildHarpStrings();
  const { plucks } = strings;
  const hits = new Map<string, number>();
  strings.update(hits, 0, 0);
  expect(plucks.version).toBe(0);
  hits.set("harp:2", 1);
  hits.set("harp:5", 1.2);
  strings.update(hits, 1.2, 0);
  expect(plucks.getX(2)).toBeCloseTo(Math.sin(12) * .04 * Math.exp(-.5));
  expect(plucks.getY(2)).toBeCloseTo(Math.exp(-.5));
  expect(plucks.getY(5)).toBe(1);
  expect(plucks.getY(3)).toBe(0);
  strings.update(hits, 2.5, 0);
  expect(plucks.getY(2)).toBe(0);
  expect(plucks.getY(5)).toBeGreaterThan(0);
  strings.update(hits, 3, 0);
  expect(plucks.array.every(n => n === 0)).toBe(true);
  const version = plucks.version;
  strings.update(hits, 4, 0);
  expect(plucks.version).toBe(version);
  strings.update(hits, 5, 1);
  expect(strings.mesh.visible).toBe(false);
  strings.update(hits, 6, 0);
  expect(strings.mesh.visible).toBe(true);
  expect(strings.mesh.material.opacity).toBe(1);
  strings.dispose();
});
