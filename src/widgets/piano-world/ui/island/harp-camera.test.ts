import { Vector3 } from "three";
import { expect, it } from "vitest";
import { LOOKOUT } from "../../engine/falls-trail";
import { CAVE, CAVE_PORTAL, CLIFF } from "../../engine/island";
import { REGIONS } from "../../engine/regions";
import { createHallCamera, followHall } from "./hall-camera";
import { insidePassage, lookingOutThroughArch, passageWeight } from "./harp-camera";

const offset = new Vector3(...REGIONS.hall.camera);
const center = CAVE_PORTAL.x;

it("keeps the hall orbit at the strings, both banks, the summit and behind the cave", () => {
  for (const [x, y] of [[center, 0], [center, CLIFF.top], [CLIFF.x0 + 6, 0], [CLIFF.x1 - 6, 0]]) {
    const state = createHallCamera();
    const eye = new Vector3(), look = new Vector3();
    for (let z = CLIFF.front + 24; z >= CAVE.back - 10; z -= 0.25) {
      if (x === center && !y && z < CLIFF.front + 2.1 && z >= CAVE.back) continue;
      const player = new Vector3(x, y, z);
      followHall(state, eye, look, player, y, 0, offset, 1 / 60);
      expect(insidePassage(player)).toBe(false);
      expect(eye).toEqual(player.clone().add(offset));
      expect(look.z).toBeCloseTo(player.z - 1.2);
    }
  }
  expect(passageWeight(new Vector3(center, CLIFF.top, CLIFF.front - 3))).toBe(0);
});

it("moves smoothly through the water at every heading, retracing the same view on exit", () => {
  for (const yaw of [0, Math.PI / 2, Math.PI]) {
    const state = createHallCamera();
    const eye = new Vector3(), look = new Vector3();
    let previous = offset.z;
    const ranges: number[] = [];
    for (let i = 0; i <= 160; i++) {
      const depth = Math.min(i, 160 - i) / 10 - 3;
      const player = new Vector3(center, 0, CLIFF.front - depth);
      followHall(state, eye, look, player, 0, yaw, offset, 1 / 60);
      const range = Math.hypot(eye.x - center, eye.z - player.z);
      expect(Math.abs(range - previous)).toBeLessThan(0.25);
      expect(look.x).toBeCloseTo(center - 1.2 * Math.sin(yaw));
      expect(look.z).toBeCloseTo(player.z - 1.2 * Math.cos(yaw));
      if (depth >= 3) expect(range).toBeCloseTo(7);
      if (i <= 80) ranges.push(range);
      else expect(range).toBeCloseTo(ranges[160 - i]);
      previous = range;
    }
  }
});

it("keeps the passage enclosed and the orbit level throughout a jump along either wall", () => {
  for (const x of [CAVE.x0 + .42, center, CAVE.x1 - .42]) {
    const state = createHallCamera();
    const eye = new Vector3(), look = new Vector3();
    for (const y of [0, 1, 2, 1, 0]) {
      const player = new Vector3(x, y, CLIFF.front - 4);
      const near = followHall(state, eye, look, player, 0, 0, offset, 1 / 60);
      expect(insidePassage(player)).toBe(true);
      expect(passageWeight(player)).toBe(1);
      expect(eye.y).toBeCloseTo(5.1);
      expect(near).toBeGreaterThan(eye.distanceTo(state.chest));
    }
  }
});

it("only clears the outside view when the camera looks out through the arch", () => {
  const player = new Vector3(center, 0, CLIFF.front + 3);
  const behind = new Vector3(center, 12, CLIFF.front - 6);
  expect(lookingOutThroughArch(player, behind)).toBe(true);
  expect(lookingOutThroughArch(player, player.clone().add(offset))).toBe(false);
  expect(lookingOutThroughArch(player, behind.clone().setX(CLIFF.x0))).toBe(false);
  expect(lookingOutThroughArch(player.clone().setY(CLIFF.top), behind)).toBe(false);
  const lookout = new Vector3(LOOKOUT.x, LOOKOUT.top, LOOKOUT.z);
  expect(lookingOutThroughArch(lookout, new Vector3(center - 4, 15, CLIFF.front - 1))).toBe(false);
  expect(lookingOutThroughArch(player.clone().setZ(CLIFF.front - 1), behind)).toBe(false);
});
