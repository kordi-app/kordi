import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { CAVE, CAVE_PORTAL, CLIFF } from "../../engine/island";
import { framePassage, passageWeight } from "./harp-camera";

describe("Harp passage camera", () => {
  it("leaves the pool, adjacent cliffs and the path above the falls alone", () => {
    for (const p of [
      new Vector3(CAVE_PORTAL.x, 0, CLIFF.front + 5),
      new Vector3(CAVE.x0 - 1, 0, CLIFF.front),
      new Vector3(CAVE.x1 + 1, 0, CLIFF.front),
      new Vector3(CAVE_PORTAL.x, CLIFF.top, CLIFF.back),
      new Vector3(CAVE_PORTAL.x, 0, CAVE.back - 1),
    ]) {
      expect(passageWeight(p)).toBe(0);
    }
  });
  it("blends in through the strings and follows both sides under the lintel", () => {
    for (const x of [CAVE.x0 + .5, CAVE_PORTAL.x, CAVE.x1 - .5]) {
      const player = new Vector3(x, 0, CLIFF.front + 4);
      let previous = 0;
      for (let step = 0; step < 40; step++) {
        player.z -= .25;
        const weight = passageWeight(player);
        expect(weight).toBeGreaterThanOrEqual(previous);
        expect(weight - previous).toBeLessThan(.1);
        previous = weight;
      }
      expect(previous).toBe(1);
      const eye = new Vector3(0, 14, 20), aim = new Vector3();
      framePassage(eye, aim, player, previous);
      expect(eye.y).toBeLessThan(2.6);
      expect(eye.x).toBeGreaterThan(CAVE.x0);
      expect(eye.x).toBeLessThan(CAVE.x1);
      expect(aim.z).toBeLessThan(player.z);
    }
  });
  it("frames the passage on return and clears the arch before rising", () => {
    for (const dz of [3, 1.2]) {
      const player = new Vector3(CAVE_PORTAL.x, 0, CAVE_PORTAL.z + dz);
      const eye = new Vector3(), aim = new Vector3();
      framePassage(eye, aim, player, passageWeight(player));
      expect(eye.z).toBeLessThan(CLIFF.front);
      expect(eye.z).toBeGreaterThan(player.z);
      expect(eye.y).toBeGreaterThan(aim.y);
      expect(aim.x).toBe(CAVE_PORTAL.x);
    }
  });
});
