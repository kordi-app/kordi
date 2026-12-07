import { describe, expect, it } from "vitest";
import { BufferGeometry, Float32BufferAttribute } from "three";
import { SPECIES } from "../../lib/neon-fishing";
import { buildFishModel } from "../neon-fishing/models/specimen";
import { addSwimTargets } from "./fish-motion";

describe("fish swim preview", () => {
  const geometry = () => new BufferGeometry().setAttribute("position", new Float32BufferAttribute([
    1, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, -1,
  ], 3));

  it("keeps the head stationary and bends the tail from the unchanged source mesh", () => {
    const mesh = geometry();
    addSwimTargets(mesh, "smelt");
    const [sin, cos] = mesh.morphAttributes.position!;
    expect(mesh.morphTargetsRelative).toBe(true);
    expect(mesh.getAttribute("position").getX(1)).toBe(-1);
    expect(Math.hypot(sin.getZ(0), cos.getZ(0))).toBe(0);
    expect(Math.hypot(sin.getZ(1), cos.getZ(1))).toBeCloseTo(0.15);
  });

  it("flaps the ray's wings symmetrically, without bending the centerline", () => {
    const mesh = geometry();
    addSwimTargets(mesh, "stingray");
    const [sin, cos] = mesh.morphAttributes.position!;
    expect(Math.hypot(sin.getY(0), cos.getY(0))).toBe(0);
    expect(Math.hypot(sin.getY(2), cos.getY(2))).toBeCloseTo(0.21);
    expect(sin.getY(3)).toBe(sin.getY(2));
    expect(cos.getY(3)).toBe(cos.getY(2));
  });

  it("prepares two valid deformation targets for all catalog specimens", () => {
    for (const fish of SPECIES) {
      const mesh = buildFishModel(fish);
      try {
        addSwimTargets(mesh, fish);
        const targets = mesh.morphAttributes.position!;
        expect(targets.map((target) => target.count), fish).toEqual(Array(2).fill(mesh.getAttribute("position").count));
        for (const target of targets) expect(target.array.every(Number.isFinite), fish).toBe(true);
      } finally {
        mesh.dispose();
      }
    }
  });
});
