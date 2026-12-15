import { Vector3 } from "three";
import { expect, it } from "vitest";
import { CLIFF, STAIRS, TOWER, BELFRY } from "../../engine/island";
import { REGIONS } from "../../engine/regions";
import { terrainBlocked, terrainCameraBlocked } from "../../engine/terrain";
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

it("keeps the free view when the player walks behind a lamp, gate pier or belfry post", () => {
  for (const [x, y, z, yaw] of [
    [3.4, 0, -34, 0],
    [0, 0, -42.38, Math.PI / 4],
    [0, 0, -42.38, -Math.PI / 4],
    [TOWER.x - BELFRY.inset, TOWER.top, -44.3, 0],
  ]) {
    const camera = createHallCamera();
    const offset = new Vector3(...REGIONS.hall.camera).applyAxisAngle(new Vector3(0, 1, 0), yaw);
    const focus = new Vector3(0, 0.6, -1.2).applyAxisAngle(new Vector3(0, 1, 0), yaw);
    for (let i = -20; i <= 20; i++) {
      const player = new Vector3(x + i * 0.05, y, z);
      const eye = player.clone().add(offset);
      const aim = player.clone().add(focus);
      const inset = clearHallCamera(camera, eye, aim, player, 1 / 60);
      const at = JSON.stringify({ x, y, z, yaw, i });
      expect(eye, at).toEqual(player.clone().add(offset));
      expect(aim, at).toEqual(player.clone().add(focus));
      expect(inset, at).toBe(0);
      expect(camera.localScale, at).toBe(1);
    }
  }
});

it("leaves the smoothed camera alone when crossing the lamp at walking speed", () => {
  for (const fps of [30, 60, 120]) {
    const state = createHallCamera();
    const offset = new Vector3(...REGIONS.hall.camera);
    const focus = new Vector3(0, 0.6, -1.2);
    const start = new Vector3(1.3, 0, -34);
    state.eye.copy(start).add(offset);
    state.aim.copy(start).add(focus);
    for (let i = 0; i <= 2 * fps; i++) {
      const player = start.clone();
      player.x += 4.2 * (1 - Math.abs(1 - i / fps));
      const blend = 1 - Math.exp(-4 / fps);
      const eye = state.eye.lerp(player.clone().add(offset), blend).clone();
      const aim = state.aim.lerp(player.clone().add(focus), blend).clone();
      clearHallCamera(state, eye, aim, player, 1 / fps);
      expect(eye).toEqual(state.eye);
      expect(aim).toEqual(state.aim);
      expect(state.localScale).toBe(1);
    }
  }
});

it("stops before the tower wall without tipping the view overhead", () => {
  const state = createHallCamera();
  for (const { x, z, top } of STAIRS) {
    const player = new Vector3(x, top, z);
    const eye = player.clone().add(new Vector3(...REGIONS.hall.camera));
    const aim = player.clone().add(new Vector3(0, 0.6, -1.2));
    const direction = aim.clone().sub(eye).normalize();
    clearHallCamera(state, eye, aim, player, 1 / 60);
    expect(aim.sub(eye).normalize().distanceTo(direction)).toBeLessThan(1e-8);
    if (z < TOWER.z - TOWER.half && Math.abs(x - TOWER.x) < TOWER.half) {
      expect(eye.z).toBeLessThan(TOWER.z - TOWER.half);
    }
  }
});

it("blocks both the player and the camera itself from entering an opaque post", () => {
  for (const [x, y, z, fromZ] of [
    [3.4, 0, -32, -34],
    [2.75, 0, -43, -41],
    [-BELFRY.inset, TOWER.top, TOWER.z + BELFRY.inset, -44.3],
  ]) {
    const player = new Vector3(x, y, fromZ);
    expect(terrainBlocked(TERRAINS.island, x, fromZ, y)).toBe(false);
    const eye = new Vector3(x, y + 1.9, z);
    const aim = player.clone().add(new Vector3(0, 1.4, 0));
    expect(terrainBlocked(TERRAINS.island, x, z, y)).toBe(true);
    expect(terrainCameraBlocked(TERRAINS.island, eye.x, eye.y, eye.z, 0.19)).toBe(true);
    clearHallCamera(createHallCamera(), eye, aim, player, 1 / 60);
    expect(terrainCameraBlocked(TERRAINS.island, eye.x, eye.y, eye.z, 0.19)).toBe(false);
  }
});

it("fits below the next flight of the intact bell tower stairs and under its roof", () => {
  for (const { x, z, top } of STAIRS) {
    const { eye, state, inset } = frame(x, top, z);
    const sample = new Vector3();
    for (let i = 1; i <= 24; i++) {
      sample.lerpVectors(state.chest, eye, i / 24);
      expect(terrainCameraBlocked(TERRAINS.island, sample.x, sample.y, sample.z, 0.08)).toBe(false);
    }
    expect((eye.distanceTo(state.chest) + inset) / state.localScale).toBeGreaterThanOrEqual(3.6 - 1e-8);
  }
  expect(frame(1.4, TOWER.top, TOWER.z).eye.y).toBeLessThan(TOWER.top + BELFRY.height);
});

it("keeps both landings behind the crossing readable over the rail and follows through the water", () => {
  for (const [x, y, z] of [
    [-62, 12.48, -55],
    [-59, 13.99, -54.8],
    [-76, 14.78, -50],
  ]) {
    const { eye, state, inset } = frame(x, y, z);
    expect(inset).toBe(0);
    expect(state.chest.distanceTo(eye)).toBeGreaterThan(6);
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
