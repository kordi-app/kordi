import { readFileSync } from "node:fs";
import { Box3, Mesh, Raycaster, Vector3 } from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { expect, it } from "vitest";
import { GRASS } from "../../engine/nature";
import { streamSection } from "../../engine/island";
import { TRAVEL_STONE_PARTS } from "../travel-stone-assets";
import { HALL_FALLS_PARTS, type HallFallsMeshes } from "./hall-falls-assets";
import { buildIslandDressing, buildStreamStones } from "./island-dressing";

function load(file: string) {
  const source = new URL(`../../../../../public/world/models/${file}`, import.meta.url);
  const bytes = Uint8Array.from(readFileSync(source)).buffer;
  return new Promise<GLTF>((ok, fail) => new GLTFLoader().parse(bytes, "", ok, fail));
}

it("merges all authored creek and coast parts with the live scenery batches", async () => {
  const { scene } = await load("hall-falls.glb");
  const models = Object.fromEntries(HALL_FALLS_PARTS.map((name) => [
    name, (scene.getObjectByName(name) as Mesh).geometry,
  ])) as HallFallsMeshes;
  const coast = buildIslandDressing(models);
  const creek = buildStreamStones(models);
  expect(coast.length).toBeGreaterThan(3);
  expect(creek.getAttribute("position").count).toBeGreaterThan(1000);
  for (const part of [...coast, creek]) {
    expect(part.getAttribute("color").count).toBe(part.getAttribute("position").count);
    expect(part.getAttribute("uv").count).toBe(part.getAttribute("position").count);
    part.dispose();
  }
});

it("leaves a spare margin along the creek and at the bridge approaches", () => {
  for (const tuft of GRASS) {
    const channel = streamSection(tuft.z);
    const bank = Math.abs(tuft.x - channel.x) - channel.halfWidth;
    expect(bank).toBeGreaterThanOrEqual(1.05);
    if (Math.abs(tuft.z) < 4.4) expect(bank).toBeGreaterThanOrEqual(5.1);
  }
});

it("keeps the Blender gate open through the center and the warp plinth grounded", async () => {
  const { scene } = await load("travel-stones.glb");
  for (const name of TRAVEL_STONE_PARTS) {
    const mesh = scene.getObjectByName(name);
    expect(mesh).toBeInstanceOf(Mesh);
    expect((mesh as Mesh).geometry.hasAttribute("color")).toBe(true);
  }
  const frame = scene.getObjectByName("Portal_Frame")!;
  const bounds = new Box3().setFromObject(frame);
  expect(bounds.max.y - bounds.min.y).toBeGreaterThan(2.25);
  const ray = new Raycaster(new Vector3(0, 0, 3), new Vector3(0, 0, -1));
  expect(ray.intersectObject(frame, false)).toHaveLength(0);
  expect(new Box3().setFromObject(scene.getObjectByName("Warp_Plinth")!).min.y).toBeCloseTo(0);
});
