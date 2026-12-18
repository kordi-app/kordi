import { Group, InstancedMesh, Mesh, MeshBasicMaterial, PerspectiveCamera } from "three";
import { expect, it, vi } from "vitest";
import { buildMeadow } from "./field";
import { buildPasture } from "./pasture-scene";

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
