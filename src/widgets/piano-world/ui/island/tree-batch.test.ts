import { Box3, Color, InstancedMesh, Matrix4, PerspectiveCamera, Vector3 } from "three";
import { expect, it } from "vitest";
import { MeadowView } from "./meadow-view";
import { treeBatch, treeDetail, type TreeCell } from "./tree-batch";

function tree(z: number): TreeCell {
  const matrix = new Matrix4().makeTranslation(0, 0, z);
  return {
    matrix, leaf: new Color("green"), trunk: new Color("brown"),
    bounds: new Box3(new Vector3(-1, -1, z - 1), new Vector3(1, 1, z + 1)),
    hidden: false, inRange: true, detailed: true, detailedShadow: false,
  };
}

function stand(cells: TreeCell[], shadow = false, inspect = false) {
  const batch = treeBatch(cells, shadow ? "detailedShadow" : "detailed", !shadow, inspect);
  const trunk = batch.bark.current = new InstancedMesh(undefined, undefined, cells.length);
  const leaves = batch.foliage.current = new InstancedMesh(undefined, undefined, cells.length);
  trunk.intersectsFrustum = leaves.intersectsFrustum = batch.intersects;
  return { trunk, leaves, batch };
}

it("packs each view independently, including off-screen casters and a reversed mirror", () => {
  const cells = [tree(-10), tree(10)];
  const { trunk, leaves, batch } = stand(cells);
  const shadow = stand(cells, true);
  const camera = new PerspectiveCamera(50, 1, .1, 100);
  const view = new MeadowView();
  const matrix = new Matrix4();
  view.refresh(camera, 0);
  expect(trunk.intersectsFrustum(view.frustum)).toBe(true);
  expect(leaves.count).toBe(1);
  leaves.getMatrixAt(0, matrix);
  expect(matrix).toEqual(cells[0].matrix);
  const version = trunk.instanceMatrix.version;
  expect(leaves.intersectsFrustum(view.frustum)).toBe(true);
  expect(trunk.instanceMatrix.version).toBe(version);
  camera.rotation.y = Math.PI;
  view.refresh(camera, 0);
  expect(shadow.leaves.intersectsFrustum(view.frustum)).toBe(true);
  shadow.trunk.getMatrixAt(0, matrix);
  expect(matrix).toEqual(cells[1].matrix);
  expect(shadow.trunk.instanceColor).toBeNull();
  trunk.getMatrixAt(0, matrix);
  expect(matrix).toEqual(cells[0].matrix);
  expect(leaves.intersectsFrustum(view.frustum)).toBe(true);
  trunk.getMatrixAt(0, matrix);
  expect(matrix).toEqual(cells[1].matrix);
  cells[1].hidden = true;
  batch.invalidate();
  expect(leaves.intersectsFrustum(view.frustum)).toBe(false);
  expect(trunk.count).toBe(0);
  cells[1].hidden = false;
  batch.invalidate();
  expect(trunk.intersectsFrustum(view.frustum)).toBe(true);
  expect(leaves.count).toBe(1);
});

it("keeps near detail through small steps at the LOD boundary", () => {
  expect(treeDetail(34 ** 2, 35, false)).toBe(true);
  expect(treeDetail(36 ** 2, 35, true)).toBe(true);
  expect(treeDetail(39 ** 2, 35, true)).toBe(false);
  expect(treeDetail(36 ** 2, 35, false)).toBe(false);
});

it("keeps the complete studio list when a shadow pass follows the orbit camera", () => {
  const { trunk, leaves } = stand([tree(-10), tree(10)], false, true);
  const camera = new PerspectiveCamera(50, 1, .1, 100);
  const view = new MeadowView();
  view.refresh(camera, 0);
  expect(trunk.intersectsFrustum(view.frustum)).toBe(true);
  expect(trunk.count).toBe(2);
  camera.rotation.y = Math.PI;
  view.refresh(camera, 0);
  const version = leaves.instanceMatrix.version;
  expect(leaves.intersectsFrustum(view.frustum)).toBe(true);
  expect(leaves.instanceMatrix.version).toBe(version);
  expect(leaves.count).toBe(2);
});
