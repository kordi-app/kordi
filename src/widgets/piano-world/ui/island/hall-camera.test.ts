import { Vector3 } from "three";
import { expect, it } from "vitest";
import { CLIFF, STAIRS, TOWER, BELFRY } from "../../engine/island";
import { REGIONS } from "../../engine/regions";
import { terrainCameraBlocked } from "../../engine/terrain";
import { TERRAINS } from "../../engine/terrains";
import { clearHallCamera, createHallCamera } from "./hall-camera";
import { clearRavineCamera, frameFalls, framePassage, passageWeight } from "./harp-camera";

function frame(x: number, y: number, z: number) {
  const player = new Vector3(x, y, z);
  const state = createHallCamera();
  const eye = player.clone().add(new Vector3(...REGIONS.hall.camera));
  const aim = new Vector3(x, y + 0.6, z - 1.2);
  frameFalls(eye, aim, player);
  framePassage(eye, aim, player, passageWeight(player));
  clearRavineCamera(eye, aim, player, y);
  const inset = clearHallCamera(state, eye, aim, player, 1 / 60);
  expect(player.toArray()).toEqual([x, y, z]);
  return { eye, state, inset };
}

it("fits below the next flight of the intact bell tower stairs and under its roof", () => {
  for (const { x, z, top } of STAIRS) {
    const { eye, state, inset } = frame(x, top, z);
    const sample = new Vector3();
    for (let i = 1; i <= 24; i++) {
      sample.lerpVectors(state.chest, eye, i / 24);
      expect(terrainCameraBlocked(TERRAINS.island, sample.x, sample.y, sample.z, 0.08)).toBe(false);
    }
    expect(state.distance + inset).toBeGreaterThanOrEqual(2.85);
  }
  expect(frame(1.4, TOWER.top, TOWER.z).eye.y).toBeLessThan(TOWER.top + BELFRY.height);
});

it("keeps both landings behind the crossing readable over the rail and follows through the water", () => {
  for (const [x, y, z] of [
    [-62, 12.48, -55],
    [-59, 13.99, -54.8],
    [-76, 14.78, -50],
  ]) {
    const { state, inset } = frame(x, y, z);
    expect(inset).toBe(0);
    expect(state.distance).toBeGreaterThan(6);
  }
  // Isolate bridge framing from the separate collisions with the pond rim.
  const bank = new Vector3(-81, 13, -55);
  const original = bank.clone().add(new Vector3(...REGIONS.hall.camera));
  const framed = original.clone();
  frameFalls(framed, bank.clone(), bank);
  expect(framed).toEqual(original);
  const { eye } = frame(-62, 0, CLIFF.front - 4);
  expect(eye.z).toBeLessThan(CLIFF.front);
  expect(eye.z).toBeGreaterThan(CLIFF.front - 4);
});

it("leaves the plaza and pipe forest view untouched", () => {
  for (const [x, z] of [
    [4, 3.85],
    [-73.5, -22],
  ]) {
    expect(frame(x, 0, z).eye.toArray()).toEqual([x, 12, z + 14]);
  }
});
