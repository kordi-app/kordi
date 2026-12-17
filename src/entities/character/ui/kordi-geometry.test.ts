import { readFileSync } from "node:fs";
import { Vector3, type BufferGeometry, type Mesh } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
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

function expectSmoothSeam(geometry: BufferGeometry) {
  const { position, normal, uv } = geometry.attributes;
  const first = new Map<number, number>();
  const last = new Map<number, number>();
  for (let i = 0; i < uv.count; i++) {
    // All longitudes meet at each pole. Blender discards the zero-area end faces.
    if (uv.getY(i) === 0 || uv.getY(i) === 1) continue;
    if (uv.getX(i) === 0) first.set(uv.getY(i), i);
    if (uv.getX(i) === 1) last.set(uv.getY(i), i);
  }
  expect(first.size).toBeGreaterThan(8);
  expect(new Set(last.keys())).toEqual(new Set(first.keys()));
  const at = (attribute: typeof position, index: number) => new Vector3().fromBufferAttribute(attribute, index);
  for (const [height, a] of first) {
    const b = last.get(height)!;
    expect(at(position, a).distanceTo(at(position, b))).toBeLessThan(1e-6);
    expect(at(normal, a).distanceTo(at(normal, b))).toBeLessThan(1e-6);
  }
}

it("shades both sides of Kordi's UV seams alike in the shipped model", async () => {
  const asset = new URL("../../../../public/world/wardrobe/kordi.glb", import.meta.url);
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(readFileSync(asset)).buffer, "");
  for (const name of ["Body", "Mitten", "Boot"]) {
    const part = scene.getObjectByName(`kordi_${name}`) as Mesh;
    expectSmoothSeam(part.geometry);
  }
});

it("keeps the same smooth seams while loading and at a distance", () => {
  for (const shape of [makeBody, makeArm, makeFoot]) {
    expectSmoothSeam(shape());
    expectSmoothSeam(shape(true));
  }
});
