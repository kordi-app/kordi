import {
  BoxGeometry, Frustum, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial,
  PerspectiveCamera, Points, Scene, Vector3, type WebGLRenderer,
} from "three";
import { expect, it } from "vitest";
import { SunShadowBudget, intersectsScenery } from "../frame/scenery";
import { HallShaderWarmup } from "./hall-render";

it("prepares the hidden sea and particles once in small batches without changing the scene graph", () => {
  const scene = new Scene();
  const camera = new PerspectiveCamera();
  const shore = new Group();
  const drawn = new Mesh();
  const sea = new Mesh();
  sea.visible = false;
  const spray = new Points();
  scene.add(shore);
  const rocks = Array.from({ length: 21 }, () => new Mesh());
  shore.add(drawn, sea, spray, ...rocks);
  const original = shore.children.slice();
  const batches: Group[] = [];
  const gl = {
    properties: new Set([drawn.material]),
    compileAsync(batch: Group, eye: PerspectiveCamera, world: Scene) {
      expect(eye).toBe(camera);
      expect(world).toBe(scene);
      batches.push(batch);
      return Promise.resolve(batch);
    },
  } as unknown as WebGLRenderer;
  const warm = new HallShaderWarmup();
  warm.step(gl, scene, camera);
  expect(batches).toHaveLength(0);
  for (let i = 0; i < 60; i++) warm.step(gl, scene, camera);
  expect(batches.every(({ children }) => children.length <= 10)).toBe(true);
  const submitted = batches.flatMap(({ children }) => children);
  expect(submitted).toHaveLength(23);
  expect(new Set(submitted)).toEqual(new Set([sea, spray, ...rocks]));
  expect(shore.children).toEqual(original);
  expect(shore.children.every((child) => child.parent === shore)).toBe(true);
  expect(sea.visible).toBe(false);
});

it("shares a shadow map across idle frames and refreshes on movement, jumps and clock resets", () => {
  const shadow = new SunShadowBudget();
  const pos = new Vector3();
  expect(shadow.update(1, pos)).toBe(true);
  expect(shadow.update(1.016, pos)).toBe(false);
  expect(shadow.update(1.033, pos)).toBe(true);
  expect(shadow.update(1.049, pos.set(.06, 0, 0))).toBe(true);
  expect(shadow.update(1.065, pos.set(.06, .1, 0))).toBe(true);
  expect(shadow.update(1.066, pos.set(0, 0, 50))).toBe(true);
  expect(shadow.update(0, pos)).toBe(true);
});

it("culls long banks and tree batches outside a view, then draws them from the opposite side", () => {
  const camera = new PerspectiveCamera(45, 1.6, .1, 150);
  const material = new MeshBasicMaterial();
  const bank = new Mesh(new BoxGeometry(60, 1, 2), material);
  const trees = new InstancedMesh(new BoxGeometry(2, 2, 2), material, 2);
  trees.setMatrixAt(0, new Matrix4().makeTranslation(-28, 0, 0));
  trees.setMatrixAt(1, new Matrix4().makeTranslation(28, 0, 0));
  for (const mesh of [bank, trees]) {
    mesh.position.z = 12;
    mesh.updateMatrixWorld();
    const view = new Frustum().setFromProjectionMatrix(camera.projectionMatrix);
    expect(view.intersectsObject(mesh)).toBe(true);
    expect(intersectsScenery.call(mesh, view)).toBe(false);
    const reverse = new Matrix4().multiplyMatrices(camera.projectionMatrix, new Matrix4().makeRotationY(Math.PI));
    expect(intersectsScenery.call(mesh, view.setFromProjectionMatrix(reverse))).toBe(true);
  }
});
