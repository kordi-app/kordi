import { readFileSync } from "node:fs";
import { Group, InstancedMesh, Mesh, MeshBasicMaterial, PerspectiveCamera, Raycaster, Vector3 } from "three";
import { expect, it, vi } from "vitest";
import { pastureBounds, pastureHeight } from "../../engine/pasture";
import { HallModelLoader } from "../hall-model-loader";
import { createHallCamera, followHall } from "../island/hall-camera";
import { buildMeadow } from "./field";
import { buildPasture } from "./pasture-scene";

it("keeps the player's face visible past the barn, trees, posts and southeast ridge", async () => {
  async function model(name: string) {
    const bytes = readFileSync(new URL(`../../../../../public/world/models/${name}.glb`, import.meta.url));
    return (await new HallModelLoader().parseAsync(Uint8Array.from(bytes).buffer, "")).scene;
  }
  const field = buildPasture(await model("pasture"), await model("meadow"));
  try {
    const eye = new Vector3(), aim = new Vector3();
    const spots = [
      [14, -22, 0], [14, -25, 0], [13.5, 14.7, 0], [-18, 13, 0],
      [2.8, 22.8, 0], [24, 25.5, 0], [14, pastureBounds.zMin, Math.PI],
      [-pastureBounds.x, 5, -Math.PI / 2], [pastureBounds.x, -4, Math.PI / 2],
    ];
    for (const [x, z, yaw] of spots) {
      const player = new Vector3(x, pastureHeight(x, z), z);
      followHall(createHallCamera(), eye, aim, player, player.y, yaw, { x: 0, y: 12, z: 14 }, 0, "meadow");
      const toFace = player.add(new Vector3(0, 1.4, 0)).sub(eye);
      const ray = new Raycaster(eye, toFace.clone().normalize(), .1, toFace.length());
      const hit = ray.intersectObject(field.group)[0];
      expect(hit?.object.name, `obstruction at ${x}, ${z}`).toBeUndefined();
    }
  } finally {
    field.dispose();
  }
});

it.each(["meadow", "pasture"])("restores %s after a camera turn and uploads only live instances", fieldName => {
  const source = new Group();
  const shape = new Mesh(undefined, new MeshBasicMaterial());
  vi.spyOn(source, "getObjectByName").mockReturnValue(shape);
  const field = fieldName === "meadow" ? buildMeadow(source) : buildPasture(source, source);
  const camera = new PerspectiveCamera(45, 1.6, .1, 185);
  const grass = field.group.getObjectByName("Grass") as InstancedMesh;
  const look = (angle: number) => {
    camera.position.set(14 * Math.sin(angle), 12, 10 + 14 * Math.cos(angle));
    camera.lookAt(0, 1, 10);
    field.tick(0, 10, 1, camera);
  };
  try {
    look(0);
    const { count, instanceMatrix, instanceColor, boundingSphere } = grass;
    expect(count).toBeGreaterThan(0);
    expect(count).toBeLessThan(instanceMatrix.count);
    expect(instanceMatrix.updateRanges).toEqual([{ start: 0, count: 16 * count }]);
    expect(instanceColor?.updateRanges).toEqual([{ start: 0, count: 3 * count }]);
    const matrices = instanceMatrix.array.slice(0, 16 * count);
    const colors = instanceColor!.array.slice(0, 3 * count);
    const version = instanceMatrix.version;
    look(0);
    expect(instanceMatrix.version).toBe(version);
    look(Math.PI);
    expect(instanceMatrix.version).toBeGreaterThan(version);
    look(0);
    expect(grass.boundingSphere).toBe(boundingSphere);
    expect(grass.count).toBe(count);
    expect(instanceMatrix.array.slice(0, 16 * count)).toEqual(matrices);
    expect(instanceColor!.array.slice(0, 3 * count)).toEqual(colors);
  } finally {
    field.dispose();
    shape.geometry.dispose();
    shape.material.dispose();
  }
});
