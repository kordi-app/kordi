import { readFileSync } from "node:fs";
import { Box3, Mesh, Raycaster, Vector3 } from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { expect, it } from "vitest";
import { LIFT } from "../../engine/falls-trail";
import { CLIFF } from "../../engine/island";
import { BODY_RADIUS } from "../../engine/physics";
import { terrainBlocked } from "../../engine/terrain";
import { TERRAINS } from "../../engine/terrains";
import { POOL } from "../../engine/water";
import { HALL_FALLS_PARTS } from "./hall-falls-assets";
import { poolRadius } from "./pool-shore";

const asset = new URL("../../../../../public/world/models/hall-falls.glb", import.meta.url);

it("loads the Blender landscape kits with correct placement, detail levels and water UVs", async () => {
  const data = Uint8Array.from(readFileSync(asset)).buffer;
  const { scene } = await new Promise<GLTF>((ok, fail) => new GLTFLoader().parse(data, "", ok, fail));
  const meshes = Object.fromEntries(HALL_FALLS_PARTS.map((name) => {
    const part = scene.getObjectByName(name);
    expect(part).toBeInstanceOf(Mesh);
    const mesh = part as Mesh;
    expect(mesh.geometry.hasAttribute("color")).toBe(true);
    expect(mesh.position.length()).toBeCloseTo(0);
    return [name, mesh];
  }));
  expect(meshes.Meadow_Grass.geometry.attributes.position.count)
    .toBeGreaterThan(meshes.Meadow_Grass_Low.geometry.attributes.position.count);
  const cliff = new Box3().setFromObject(meshes.Ravine_Cliff);
  // Keep the packed attributes directly usable by Three, including the
  // signed components of the rock normals and the padding after each XYZ.
  const { normal, color } = meshes.Ravine_Cliff.geometry.attributes;
  expect(normal.array).toBeInstanceOf(Int8Array);
  expect(color.array).toBeInstanceOf(Uint8Array);
  expect(normal.normalized && color.normalized).toBe(true);
  let maxError = 0;
  const direction = new Vector3();
  for (let i = 0; i < normal.count; i++) {
    const length = direction.fromBufferAttribute(normal, i).length();
    maxError = Math.max(maxError, Math.abs(length - 1));
  }
  expect(maxError).toBeLessThan(.008);
  expect(cliff.min.x + POOL.x).toBeCloseTo(CLIFF.x0, 0);
  expect(cliff.max.x + POOL.x).toBeCloseTo(CLIFF.x1, 0);
  expect(cliff.max.y).toBeGreaterThan(CLIFF.top);
  // At player height the center ray goes to the back wall, but the banks still meet the face.
  const towardCave = new Vector3(0, 0, -1);
  const ray = (x: number) => new Raycaster(new Vector3(x, 1.5, 2), towardCave)
    .intersectObject(meshes.Ravine_Cliff, false)[0]?.point.z;
  expect(ray(0)).toBeLessThan(-9);
  expect(ray(3.1)).toBeGreaterThan(-2);
  // On both sides of the lower lift, compare the collision boundary with
  // the actual exported cliff at torso height, not just the flat cliff box.
  for (let i = -10; i <= 7; i++) {
    const x = LIFT.x + i * 0.25;
    const surface = ray(x - POOL.x)! + CLIFF.front;
    expect(terrainBlocked(TERRAINS.island, x, surface + BODY_RADIUS - 0.01, LIFT.low), `cliff at x=${x}`).toBe(true);
    expect(terrainBlocked(TERRAINS.island, x, LIFT.z, LIFT.low), `approach at x=${x}`).toBe(false);
  }
  // All three rear sections must have a continuous, sculpted exterior.
  for (const x of [-12, 0, 12]) {
    const depths = [1, 2.5, 4, 6, 8, 9.5, 10.5].map(y =>
      new Raycaster(new Vector3(x, y, -22), new Vector3(0, 0, 1))
        .intersectObject(meshes.Ravine_Cliff, false)[0]?.point.z);
    expect(depths.every(Number.isFinite)).toBe(true);
    expect(Math.max(...depths) - Math.min(...depths)).toBeGreaterThan(.55);
  }
  const pool = meshes.Ravine_Pool.geometry.attributes.position;
  for (let i = 0; i < pool.count; i++) {
    const x = pool.getX(i), z = pool.getZ(i), radius = Math.hypot(x, z);
    if (radius > 0.1) expect(radius).toBeCloseTo(poolRadius(POOL.r, Math.atan2(z, x)), 3);
  }
  const sheet = meshes.Cascade_Sheet.geometry;
  // Adjacent quads share their vertices even where the flow folds over the lip.
  expect(sheet.index!.count / sheet.attributes.position.count).toBeGreaterThan(4);
  const vertices = Array.from({ length: sheet.attributes.position.count }, (_, i) => i);
  const lip = vertices.filter(i => sheet.attributes.uv.getY(i) === 1 && sheet.attributes.uv.getX(i) <= 1);
  expect(lip.length).toBeGreaterThan(16);
  expect(lip.every(i => sheet.attributes.position.getY(i) > CLIFF.top + .25)).toBe(true);
  expect(vertices.some(i => sheet.attributes.position.getZ(i) < -8 && sheet.attributes.uv.getY(i) > 1)).toBe(true);
  expect(vertices.some(i => sheet.attributes.uv.getX(i) >= 2 && sheet.attributes.position.getZ(i) > 1.15)).toBe(true);
  const pipe = new Box3().setFromObject(meshes.Forest_Organ);
  expect(pipe.min.y).toBeCloseTo(-0.5);
  expect(pipe.max.y).toBeCloseTo(0.5);
  expect(pipe.max.x).toBeCloseTo(1, 1);
  expect(scene.getObjectByName("Forest_Organ_Growth")).toBeUndefined();
});
