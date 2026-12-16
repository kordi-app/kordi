import { Frustum, Matrix4, PerspectiveCamera } from "three";
import { expect, it } from "vitest";
import { mirrorTick, waterInView } from "./reflection-budget";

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
