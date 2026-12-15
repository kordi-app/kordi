import { Vector3 } from "three";
import { expect, it } from "vitest";
import { CAVE, CAVE_PORTAL, CLIFF } from "../../engine/island";
import { REGIONS } from "../../engine/regions";
import { createHallCamera, followHall } from "./hall-camera";
import { passageWeight } from "./harp-camera";

it("changes the passage lighting without steering or zooming at either side of the falls", () => {
  for (const x of [CAVE.x0 + 0.5, CAVE_PORTAL.x, CAVE.x1 - 0.5, CLIFF.x0 + 6, CLIFF.x1 - 6]) {
    const state = createHallCamera();
    const offset = new Vector3(...REGIONS.hall.camera);
    const eye = new Vector3(), look = new Vector3();
    for (let z = CLIFF.front + 24; z >= CAVE.back - 10; z -= 0.25) {
      const player = new Vector3(x, 0, z);
      const near = followHall(state, eye, look, player, 0, 0, offset, 1 / 60);
      expect(eye).toEqual(player.clone().add(offset));
      expect(look.z).toBeCloseTo(player.z - 1.2);
      if (z < CLIFF.front - 1 && z >= CAVE.back && x > CAVE.x0 && x < CAVE.x1) {
        expect(passageWeight(player)).toBe(1);
        expect(near).toBeGreaterThan(0.1);
      }
    }
  }
  expect(passageWeight(new Vector3(CAVE_PORTAL.x, CLIFF.top, CLIFF.front - 3))).toBe(0);
});
