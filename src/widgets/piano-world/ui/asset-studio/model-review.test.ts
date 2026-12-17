import { expect, it } from "vitest";
import { BoxGeometry, Group, InstancedMesh, Mesh, MeshStandardMaterial, Texture } from "three";
import { modelStats } from "./model-review";

it("counts rendered triangles and shared resources, preserving named shapes", () => {
  const scene = new Group();
  const box = new BoxGeometry();
  const material = new MeshStandardMaterial({ map: new Texture() });
  const first = new Mesh(box, material);
  first.morphTargetDictionary = { TailSweep: 0, FinFlex: 1 };
  const hidden = new Mesh(box);
  hidden.visible = false;
  const unindexed = box.toNonIndexed();
  unindexed.setAttribute("color", unindexed.getAttribute("normal").clone());
  scene.add(first, new InstancedMesh(unindexed, material, 3), hidden);
  expect(modelStats(scene)).toEqual({ triangles: 48, materials: 1, textures: 1, meshes: 2,
    colored: 1, shapes: ["TailSweep", "FinFlex"] });
});
