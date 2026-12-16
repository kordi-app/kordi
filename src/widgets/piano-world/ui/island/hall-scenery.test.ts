import { Vector3, type BufferGeometry } from "three";
import { expect, it } from "vitest";
import { aquariumBeds, aquariumCabinet, aquariumGlass } from "../neon-fishing/aquarium-geometry";
import { flagstones } from "./flagstones";
import { flowerPetals, flowerStem } from "./ground-plants";
import { lampIronGeometry } from "./night-lights";

function checkMesh(g: BufferGeometry, triangles: number) {
  const { position, color, normal } = g.attributes;
  expect(color.count).toBe(position.count);
  expect(normal.count).toBe(position.count);
  expect(g.groups).toHaveLength(0);
  expect(g.index!.count / 3).toBeLessThanOrEqual(triangles);
  g.computeBoundingBox();
  const box = g.boundingBox!;
  expect(Number.isFinite(box.getSize(new Vector3()).length())).toBe(true);
  g.dispose();
  return box;
}

it("keeps petal and pollen heights aligned, and the lamp rooted", () => {
  const stem = checkMesh(flowerStem(), 30), petals = checkMesh(flowerPetals(), 30);
  expect(stem.min.y).toBeLessThan(0);
  expect(stem.max.y).toBeGreaterThan(petals.min.y);
  expect(petals.min.y).toBeCloseTo(.56, 1);
  const lamp = checkMesh(lampIronGeometry(), 550);
  expect(lamp.min.y).toBeCloseTo(0);
  expect(lamp.max.y).toBeGreaterThan(3);
});

it("keeps the three exhibits and glass inside the cabinet and under its roof", () => {
  const cabinet = checkMesh(aquariumCabinet(), 4600);
  expect(cabinet.containsBox(checkMesh(aquariumBeds(), 7000))).toBe(true);
  expect(cabinet.containsBox(checkMesh(aquariumGlass(), 30))).toBe(true);
});

it("bakes low flagstones with upward-facing tops in a single draw", () => {
  const stones = flagstones();
  const { position } = stones.attributes;
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  const index = stones.index!;
  let minimum = Infinity;
  for (let i = 0; i < index.count; i += 3) {
    a.fromBufferAttribute(position, index.getX(i));
    b.fromBufferAttribute(position, index.getX(i + 1));
    c.fromBufferAttribute(position, index.getX(i + 2));
    minimum = Math.min(minimum, b.sub(a).cross(c.sub(a)).y);
  }
  expect(minimum).toBeGreaterThan(0);
  const box = checkMesh(stones, 7000);
  expect(box.min.y).toBeLessThan(-.01);
  expect(box.max.y).toBeLessThan(.03);
});
