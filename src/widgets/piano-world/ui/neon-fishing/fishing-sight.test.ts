import { Box3, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { blocksFishingSight, createFishingSight, updateFishingSight } from "./fishing-sight";

const tree = (x: number, y: number, z: number) => new Box3(
  new Vector3(x - 0.6, y - 0.9, z - 0.6),
  new Vector3(x + 0.6, y + 0.9, z + 0.6),
);

describe("fishing camera sight lines", () => {
  const eye = new Vector3(0, 5, 0);
  const angler = new Vector3(0, 1, 8);
  const float = new Vector3(6, 0, 14);
  const hit = new Vector3();

  it("clears the trees that hide either the angler or the float", () => {
    const sight = createFishingSight();
    updateFishingSight(sight, eye, angler, float);
    expect(blocksFishingSight(sight, tree(0, 3, 4), hit)).toBe(true);
    expect(blocksFishingSight(sight, tree(3, 2.5, 7), hit)).toBe(true);
    expect(blocksFishingSight(sight, tree(0, 0, 9), hit)).toBe(false);
    expect(blocksFishingSight(sight, tree(3, 0, 7), hit)).toBe(false);
    expect(blocksFishingSight(sight, tree(0, 5, -2), hit)).toBe(false);
    expect(blocksFishingSight(sight, tree(6.4, 0, 15), hit)).toBe(false);
  });

  it("clears around the camera when it is inside a crown and restores trees after fishing", () => {
    const sight = createFishingSight();
    updateFishingSight(sight, eye, angler, null);
    expect(blocksFishingSight(sight, tree(0, 5, 0), hit)).toBe(true);
    expect(blocksFishingSight(sight, tree(3, 2.5, 7), hit)).toBe(false);
    sight.active = false;
    expect(blocksFishingSight(sight, tree(0, 5, 0), hit)).toBe(false);
  });
});
