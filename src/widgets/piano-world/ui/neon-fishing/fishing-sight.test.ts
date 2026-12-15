import { Box3, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { blocksFishingSight, createFishingSight, updateFishingSight, visitorFocus } from "./fishing-sight";

it("focuses on a rare approach and returns to the angler on reel", () => {
  const encounter = { grade: 4, outcome: "bite", food: "plankton", notice: 1500, arrival: 2500, taps: [] } as const;
  const rod = { castAt: 1000, biteAt: 5000, endAt: 6700, distance: 5, waterY: 0, reelAt: 0, caught: false, reduced: false, encounter };
  expect(visitorFocus(rod, 2499)).toBe(0);
  expect(visitorFocus(rod, 3000)).toBeGreaterThan(0);
  expect(visitorFocus(rod, 4000)).toBe(1);
  expect(visitorFocus({ ...rod, reduced: true }, 4000)).toBe(0);
  expect(visitorFocus({ ...rod, encounter: { ...encounter, grade: 2 } }, 4000)).toBe(0);
  expect(visitorFocus({ ...rod, reelAt: 2000 }, 3000)).toBe(0);
  const caught = { ...rod, reelAt: 5200, caught: true };
  expect(visitorFocus(caught, 5200)).toBe(1);
  expect(visitorFocus(caught, 5800)).toBe(0);
});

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
