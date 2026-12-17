import { Frustum, Matrix4, Mesh, PerspectiveCamera, PlaneGeometry } from "three";
import { expect, it } from "vitest";
import { SEA_MESH } from "./sea-surface";
import { mirrorTick, visibleSeaRows, waterInView } from "./reflection-budget";

function lookingAt(x: number, z: number, fov = 45) {
  const camera = new PerspectiveCamera(fov, 1.6, .1, 150);
  camera.position.set(x, 16, z + 12);
  camera.lookAt(x, 0, z);
  camera.updateMatrixWorld();
  return new Frustum().setFromProjectionMatrix(new Matrix4()
    .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
}

it("skips the dry plaza but keeps the sea and the creek", () => {
  expect(waterInView(lookingAt(0, 0))).toBe(false);
  expect(waterInView(lookingAt(0, 52))).toBe(true);
  expect(waterInView(lookingAt(49, 5))).toBe(true);
});

it("uses the creek's reflection plane only for shots with inland water", () => {
  expect(waterInView(lookingAt(0, 52), "sea")).toBe(true);
  expect(waterInView(lookingAt(0, 52), "inland")).toBe(false);
  expect(waterInView(lookingAt(49, 5, 22), "inland")).toBe(true);
  expect(waterInView(lookingAt(49, 5, 22), "sea")).toBe(false);
});

it("refreshes visible reflections immediately after a resize and budgets normal frames", () => {
  expect(mirrorTick(.016, 0, true, false)).toBe(false);
  expect(mirrorTick(.033, 0, true, false)).toBe(true);
  expect(mirrorTick(.033, 0, true, false, true)).toBe(false);
  expect(mirrorTick(.066, 0, true, false, true)).toBe(true);
  expect(mirrorTick(.001, 0, true, true)).toBe(true);
  expect(mirrorTick(1, 0, false, true)).toBe(false);
});

it("does not render a second scene for the dry view from the aquarium", () => {
  const camera = new PerspectiveCamera(45, 1492 / 954, .1, 150);
  camera.position.set(11.8, 12, 46.5);
  camera.lookAt(11.8, .6, 31.3);
  camera.updateMatrixWorld();
  const view = new Frustum().setFromProjectionMatrix(new Matrix4()
    .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  expect(waterInView(view)).toBe(false);
});

it("draws only complete rows of the original sea grid and moves the range with the camera", () => {
  const { width, depth, step } = SEA_MESH;
  const grid = new PlaneGeometry(width, depth, width / step, depth / step).rotateX(-Math.PI / 2);
  const sea = new Mesh(grid);
  const rowSize = 6 * width / step;
  expect(visibleSeaRows.call(sea, lookingAt(0, 0))).toBe(false);
  for (const z of [65, -80, 65]) {
    expect(visibleSeaRows.call(sea, lookingAt(0, z))).toBe(true);
    const { start, count } = grid.drawRange;
    expect(start % rowSize).toBe(0);
    expect(count % rowSize).toBe(0);
    expect(count).toBeLessThan(grid.index!.count / 2);
    const row = Math.floor((z + depth / 2) / step) * rowSize;
    expect(start).toBeLessThanOrEqual(row);
    expect(start + count).toBeGreaterThan(row);
    expect(start + count).toBeLessThanOrEqual(grid.index!.count);
  }
});
