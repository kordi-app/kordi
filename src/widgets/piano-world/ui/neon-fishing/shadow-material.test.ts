import { expect, it } from "vitest";
import { Matrix4, PerspectiveCamera, Vector3 } from "three";
import { createShadowLayer, SHADOW_CAP, uprightSeahorse } from "./shadow-material";

it("packs shadow attributes into one upload without overwriting neighbouring fish", () => {
  const { geometry, material, marks, opacity, form, swimStyle, bank, data } = createShadowLayer();
  try {
    for (const name of ["fishMark", "fishOpacity", "fishForm", "fishSwim", "fishPhase", "fishTile", "fishBank"]) {
      const attribute = geometry.getAttribute(name);
      expect(attribute.count).toBe(SHADOW_CAP);
      expect("data" in attribute && attribute.data === data).toBe(true);
    }
    const last = SHADOW_CAP - 1;
    bank.setXY(last, .8, -.4);
    expect(bank.getX(last)).toBeCloseTo(.8);
    expect(bank.getY(last)).toBeCloseTo(-.4);
    expect(bank.getY(last - 1)).toBe(0);
    marks.setXY(last, 2, -.125);
    opacity.setX(last, .75);
    form.setX(last, 11);
    swimStyle.setX(last, 4);
    expect([marks.getX(last), marks.getY(last), opacity.getX(last), form.getX(last), swimStyle.getX(last)])
      .toEqual([2, -.125, .75, 11, 4]);
    expect(swimStyle.getX(last - 1)).toBe(0);
  } finally {
    geometry.dispose();
    material.dispose();
  }
});

it("keeps a seahorse upright through a full camera orbit and both swim directions", () => {
  const matrix = new Matrix4();
  const camera = new PerspectiveCamera(50, 1, .1, 30);
  for (let i = 0; i < 16; i++) {
    const angle = i * Math.PI / 8;
    camera.position.set(Math.sin(angle) * 6, 4, Math.cos(angle) * 6);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    const right = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    for (const sign of [-1, 1]) for (const offset of [-2,0,2]) {
      uprightSeahorse(matrix, camera, right.x*offset, 0, right.z*offset, 1, angle + sign * Math.PI / 2);
      const crown = new Vector3(0, 0, .32).applyMatrix4(matrix).project(camera);
      const tail = new Vector3(0, 0, -.28).applyMatrix4(matrix).project(camera);
      const mouth = new Vector3(.22, 0, .24).applyMatrix4(matrix).project(camera);
      expect(crown.y).toBeGreaterThan(tail.y);
      expect(crown.x).toBeCloseTo(tail.x, 5);
      expect(Math.sign(mouth.x-crown.x)).toBe(sign);
      expect(crown.y-tail.y).toBeGreaterThan(.14);
    }
  }
});
