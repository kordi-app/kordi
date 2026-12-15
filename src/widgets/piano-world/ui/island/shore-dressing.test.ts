import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { type BufferGeometry, Box3, Mesh, Raycaster, Vector3 } from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { expect, it } from "vitest";
import { GRASS } from "../../engine/nature";
import { HALL_FRONT_PIER } from "../../engine/hall-pier";
import { SEA, STREAM_LEVEL, STREAM_ROCKS } from "../../engine/water";
import { streamSection } from "../../engine/island";
import { TRAVEL_STONE_PARTS } from "../travel-stone-assets";
import { CREEK_BOULDER_PARTS, HALL_FALLS_PARTS, PIANO_SURFROCK_PARTS, type HallFallsMeshes } from "./hall-falls-assets";
import { COAST_ROCKS, PIANO_REEFS, shoreRockModel, shoreRockPose } from "./coast-rocks";
import { buildIslandDressing, buildStreamStones } from "./island-dressing";
import { buildSurfContact, SURF_ATLAS, waterlineEdges } from "./surf-contact";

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
  // Batches that stretch between opposite beaches would be drawn even from the dry plaza.
  expect(coast.some(({ geometry }) => geometry.boundingSphere!.center.z < 0)).toBe(true);
  expect(coast.some(({ geometry }) => geometry.boundingSphere!.center.z > 0)).toBe(true);
  for (const { geometry } of coast) {
    expect(geometry.boundingSphere!.radius).toBeLessThan((SEA.zMax - SEA.zMin) / 2);
  }
  // The detailed rocks keep their Blender normals in a dedicated front-shore batch.
  const smooth = coast.filter((band) => band.smooth);
  expect(smooth.length).toBeGreaterThan(0);
  expect(smooth.length).toBeLessThanOrEqual(2);
  expect(creek.getAttribute("position").count).toBeGreaterThan(1000);
  for (const part of [...coast.map((band) => band.geometry), creek]) {
    expect(part.getAttribute("color").count).toBe(part.getAttribute("position").count);
    expect(part.getAttribute("uv").count).toBe(part.getAttribute("position").count);
    part.dispose();
  }
});

it("exports distinct wet-footed front surf rocks at a small runtime mesh budget", async () => {
  const { scene } = await load("hall-falls.glb");
  const profiles = PIANO_SURFROCK_PARTS.map((name) => {
    const rock = scene.getObjectByName(name) as Mesh;
    const { index, attributes: { position, color, normal } } = rock.geometry;
    const triangles = (index?.count ?? position.count) / 3;
    expect(triangles).toBeGreaterThan(300);
    expect(triangles).toBeLessThan(500);
    expect(normal.count).toBe(position.count);
    const size = new Box3().setFromObject(rock).getSize(new Vector3());
    expect(size.x).toBeLessThan(2.55);
    const bands = { dry: { sum: 0, count: 0 }, wet: { sum: 0, count: 0 } };
    for (let i = 0; i < position.count; i++) {
      const y = position.getY(i);
      if (y >= -0.08 && y <= 0.28) continue;
      const band = y > 0.28 ? bands.dry : bands.wet;
      band.sum += color.getX(i) + color.getY(i) + color.getZ(i);
      band.count++;
    }
    expect(bands.wet.sum / bands.wet.count).toBeLessThan((bands.dry.sum / bands.dry.count) * 0.85);
    return size.toArray().map((n) => n.toFixed(1)).join(",");
  });
  expect(new Set(profiles).size).toBe(PIANO_SURFROCK_PARTS.length);
});

it("places the surf contacts on the same GLB rock outlines used in game", async () => {
  const { scene } = await load("hall-falls.glb");
  const models = Object.fromEntries(HALL_FALLS_PARTS.map((name) => [
    name, (scene.getObjectByName(name) as Mesh).geometry,
  ])) as HallFallsMeshes;
  const { data, impacts } = buildSurfContact(models, 1);
  const pixel = (x: number, z: number) => {
    const { x: x0, z: z0, columns, rows, width, depth } = SURF_ATLAS;
    return (Math.floor((z - z0) * rows / depth) * columns + Math.floor((x - x0) * columns / width)) * 4;
  };
  for (const seed of [2098, 4906]) {
    const rock = COAST_ROCKS.find(({ scatter }) => scatter === seed)!.large;
    const edges = waterlineEdges(shoreRockModel(rock, models), shoreRockPose(rock));
    expect(edges.length).toBeGreaterThan(10);
    for (const [ax, az, bx, bz] of edges) expect(data[pixel((ax + bx) / 2, (az + bz) / 2)]).toBeLessThan(16);
    const impact = impacts.find(({ x, z }) => Math.abs(x - rock.x) < 3 && Math.abs(z - rock.z) < 3)!;
    expect(impact.z).toBeCloseTo(Math.max(...edges.flatMap(([, az, , bz]) => [az, bz])));
  }
  expect(data[pixel(HALL_FRONT_PIER.x, HALL_FRONT_PIER.z)]).toBe(255);
  expect(buildSurfContact(models, 3).impacts.length).toBeLessThan(impacts.length);
});

it("places the rendered offshore rocks in the raycast obstacle batches", async () => {
  const { scene } = await load("hall-falls.glb");
  const models = Object.fromEntries(HALL_FALLS_PARTS.map((name) => [
    name, (scene.getObjectByName(name) as Mesh).geometry,
  ])) as HallFallsMeshes;
  const bands = buildIslandDressing(models);
  const blockers = bands.filter((band) => band.fishingObstacle).map(({ geometry }) => new Mesh(geometry));
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 12 + SEA.level);
  const boulder = COAST_ROCKS.find(({ scatter }) => scatter === 2098)!.large;
  for (const { x, z } of [boulder, { x: 15.1, z: 52.85 }]) {
    ray.ray.origin.set(x, 12, z);
    expect(ray.intersectObjects(blockers).length).toBeGreaterThan(0);
  }
  ray.ray.origin.set(HALL_FRONT_PIER.x, 12, 55.3);
  expect(ray.intersectObjects(blockers)).toHaveLength(0);
  for (const { geometry } of bands) geometry.dispose();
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

it("gives every main creek boulder a unique profile and leaves the pier clear of both offshore reefs", async () => {
  const { scene } = await load("hall-falls.glb");
  const bounds = (name: string) => new Box3().setFromObject(scene.getObjectByName(name)!);
  expect(CREEK_BOULDER_PARTS).toHaveLength(STREAM_ROCKS.length);
  const silhouettes = CREEK_BOULDER_PARTS.map((name) => {
    const size = bounds(name).getSize(new Vector3());
    return size.toArray().map((n) => n.toFixed(1)).join(",");
  });
  expect(new Set(silhouettes).size).toBe(CREEK_BOULDER_PARTS.length);
  for (const reef of PIANO_REEFS) {
    const profile = bounds(reef.part);
    const swing = Math.hypot(Math.max(Math.abs(profile.min.x), Math.abs(profile.max.x)),
      Math.max(Math.abs(profile.min.z), Math.abs(profile.max.z))) * reef.scale;
    expect(Math.abs(reef.offsetX) - swing).toBeGreaterThan(HALL_FRONT_PIER.platformWidth / 2 + 2);
    expect(SEA.zMax + reef.fromShore).toBeGreaterThan(SEA.zMax);
    expect(profile.max.y * reef.scale).toBeGreaterThan(1.85);
  }
});

// Bake conservative horizontal spans at 5 cells per world unit from the actual world-space
// triangles. Both simulations use these spans without loading GLBs or casting per-frame rays.
function fishingRockRows(geometries: BufferGeometry[], level: number, maxZ: number) {
  const rows = new Map<number, Set<number>>();
  for (const geometry of geometries) {
    const pos = geometry.getAttribute("position"), index = geometry.index;
    for (let i = 0; i < (index?.count ?? pos.count); i += 3) {
      const a = index?.getX(i) ?? i, b = index?.getX(i+1) ?? i+1, c = index?.getX(i+2) ?? i+2;
      if (Math.max(pos.getY(a), pos.getY(b), pos.getY(c)) < level - .08) continue;
      const x0 = Math.floor(Math.min(pos.getX(a), pos.getX(b), pos.getX(c)) * 5);
      const x1 = Math.floor(Math.max(pos.getX(a), pos.getX(b), pos.getX(c)) * 5);
      const z0 = Math.floor(Math.min(pos.getZ(a), pos.getZ(b), pos.getZ(c)) * 5);
      const z1 = Math.floor(Math.max(pos.getZ(a), pos.getZ(b), pos.getZ(c)) * 5);
      for (let z = z0; z <= z1; z++) {
        if (Math.abs(z) > maxZ * 5) continue;
        let row = rows.get(z);
        if (!row) rows.set(z, row = new Set());
        for (let x = x0; x <= x1; x++) row.add(x);
      }
    }
  }
  return [...rows].sort(([a], [b]) => a - b).map(([z, cells]) => {
    const spans = [z];
    for (const x of [...cells].sort((a,b) => a-b)) {
      if (spans.length > 1 && spans.at(-1) === x) spans[spans.length-1]++;
      else spans.push(x, x+1);
    }
    return spans;
  });
}

it("keeps the shared fish collision map aligned with rendered shore and creek rocks", async () => {
  const { scene } = await load("hall-falls.glb");
  const models = Object.fromEntries(HALL_FALLS_PARTS.map(name => [name, (scene.getObjectByName(name) as Mesh).geometry])) as HallFallsMeshes;
  const bands = buildIslandDressing(models);
  const creek = buildStreamStones(models);
  const rows = [...fishingRockRows(bands.filter(b => b.fishingObstacle).map(b => b.geometry), SEA.level, Infinity),
    ...fishingRockRows([creek], STREAM_LEVEL, 21)];
  const output = new URL("../../engine/fishing-rocks.json", import.meta.url);
  if (process.env.BAKE_FISHING_ROCKS === "1") writeFileSync(output, "[\n" + rows.map(row => JSON.stringify(row)).join(",\n") + "\n]\n");
  expect(JSON.parse(readFileSync(output, "utf8"))).toEqual(rows);
  const server = (process.env.KORDI_SERVER_DIR ?? "../kordi-server") + "/src/main/resources/fishing-rocks.json";
  if (existsSync(server)) expect(JSON.parse(readFileSync(server, "utf8"))).toEqual(rows);
  for (const band of bands) band.geometry.dispose();
  creek.dispose();
});
