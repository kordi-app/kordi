import { Color, InstancedMesh, Matrix4, PerspectiveCamera, Vector3 } from "three";
import { expect, it } from "vitest";
import { fillFoliage, fillMeadow, MeadowView } from "./meadow-view";

function plant(x: number, z: number, tint: string) {
  return { centre: new Vector3(x, .45, z), matrix: new Matrix4().makeTranslation(x, 0, z), color: new Color(tint) };
}

it("keeps the same flower pose and colour when the camera turns and restores everything for inspection", () => {
  const view = new MeadowView();
  const camera = new PerspectiveCamera(45, 1.6, .1, 150);
  const plants = [plant(2, -10, "#ff0000"), plant(-3, 10, "#00ff00"), plant(200, 10, "#0000ff")];
  const flowers = new InstancedMesh(undefined, undefined, 3);
  const stems = new InstancedMesh(undefined, undefined, 3);
  const matrix = new Matrix4();
  const color = new Color();
  for (let i = 0; i < 2; i++) {
    camera.rotation.y = i * Math.PI;
    expect(view.refresh(camera, 3)).toBe(true);
    fillMeadow(plants, view.frustum, flowers, stems);
    for (const mesh of [flowers, stems]) {
      expect(mesh.count).toBe(1);
      mesh.getMatrixAt(0, matrix);
      expect(matrix).toEqual(plants[i].matrix);
      expect(mesh.instanceMatrix.updateRanges).toEqual([{ start: 0, count: 16 }]);
    }
    flowers.getColorAt(0, color);
    expect(color).toEqual(plants[i].color);
  }
  camera.position.y = 50;
  view.refresh(camera, 3);
  fillMeadow(plants, view.frustum, flowers, stems);
  expect(flowers.visible || stems.visible).toBe(false);
  fillMeadow(plants, null, flowers, stems);
  expect(flowers.visible && stems.visible).toBe(true);
  expect(stems.count).toBe(3);
  expect(flowers.count).toBe(3);
});

it("reuses the padded view for small movements and refreshes after zoom, rotation or travel", () => {
  const camera = new PerspectiveCamera(45, 1.6, .1, 150);
  const view = new MeadowView();
  expect(view.refresh(camera, 3)).toBe(true);
  expect(view.refresh(camera, 3)).toBe(false);
  camera.position.x += .4;
  expect(view.refresh(camera, 3)).toBe(false);
  camera.position.x += .2;
  expect(view.refresh(camera, 3)).toBe(true);
  camera.zoom = 1.7;
  camera.updateProjectionMatrix();
  expect(view.refresh(camera, 3)).toBe(true);
  camera.rotation.y = .1;
  expect(view.refresh(camera, 3)).toBe(true);
  const nearEdge = new Vector3(6, .45, -5);
  expect(view.frustum.containsPoint(nearEdge)).toBe(false);
  view.expand(4);
  expect(view.frustum.containsPoint(nearEdge)).toBe(true);
});

it("preserves grass placement across near and distant batches with a stable transition", () => {
  const plants = [plant(2, -10, "#ff0000"), plant(-3, -30, "#00ff00"), plant(0, 10, "#0000ff")];
  const view = new MeadowView();
  const camera = new PerspectiveCamera(45, 1.6, .1, 150);
  view.refresh(camera, 0);
  const near = new InstancedMesh(undefined, undefined, 3);
  const far = new InstancedMesh(undefined, undefined, 3);
  const fill = (z: number) => fillFoliage(plants, view.frustum, near, far, new Vector3(0, 0, z), 22);
  fill(0);
  expect([near.count, far.count]).toEqual([1, 1]);
  const matrix = new Matrix4();
  far.getMatrixAt(0, matrix);
  expect(matrix).toEqual(plants[1].matrix);
  fill(-10);
  expect([near.count, far.count]).toEqual([2, 0]);
  fill(-7);
  expect([near.count, far.count]).toEqual([2, 0]);
  near.getMatrixAt(1, matrix);
  expect(matrix).toEqual(plants[1].matrix);
});
