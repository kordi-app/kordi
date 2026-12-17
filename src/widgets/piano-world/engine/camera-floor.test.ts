import { expect, it } from "vitest";
import { createCameraFloor, trackCameraFloor } from "./camera-floor";
import { createPlayerSim } from "./player";
import { buildTerrain, terrainGround, type Solid } from "./terrain";

const prop = (top: number): Solid => ({
  foot: { shape: "circle", x: 0, z: 0, r: 0.65 }, top, bottom: top - 0.8,
});
const deck = (top: number): Solid => ({
  foot: { shape: "box", x: 0, z: 0, w: 6, d: 6 }, top, bottom: top - 0.2, platform: true,
});

function scene(solids: Solid[], base = 0) {
  const terrain = buildTerrain(solids);
  const camera = createCameraFloor();
  const player = createPlayerSim({ x: 0, y: 0, z: 0, set() {} });
  function step(x: number, y: number, airborne = false, landed = false) {
    player.pos.x = x;
    player.pos.y = y;
    player.airborne = player.jumped = airborne;
    const hit = terrainGround(terrain, x, 0, y);
    const ground = { solid: hit.index, height: hit.index === null ? base : hit.height };
    if (!airborne || landed) player.restY = ground.height;
    return trackCameraFloor(camera, terrain, base, player, ground, landed);
  }
  return { step, player };
}

it("keeps unmarked, stacked props at the underlying floor on the ground or on a deck", () => {
  for (const floor of [-2, 0, 0.5, 12]) {
    const { step, player } = scene([
      prop(floor + 0.7), prop(floor + 1.4), deck(floor + 5), ...(floor > 0 ? [deck(floor)] : []),
    ], Math.min(0, floor));
    expect(step(0, floor + 1.4)).toBe(floor);
    expect(player.restY).toBe(floor + 1.4);
    expect(step(1, floor + 2, true)).toBeCloseTo(floor);
    expect(step(2, floor)).toBe(floor);
  }
});

it("samples a continuous slope under a prop throughout flight", () => {
  const hill = { ...deck(4), baseFloor: true, heightAt: (x: number) => 2 + x / 4 };
  const { step } = scene([hill, prop(2.8)]);
  expect(step(-1, 1.75)).toBe(1.75);
  for (const x of [-0.8, -0.3, 0, 0.4, 1]) expect(step(x, 3, true)).toBeCloseTo(2 + x / 4);
  expect(step(1.5, 2.375)).toBe(2.375);
});

it("uses the foot contact radius where a rail spans neighbouring steps", () => {
  const upper = { ...deck(3.25), foot: { shape: "box" as const, x: 1.5, z: 0, w: 3, d: 3 } };
  const { step } = scene([deck(3), upper, prop(4)]);
  expect(step(-0.35, 4)).toBe(3);
  expect(step(-0.2, 4)).toBe(3.25);
});

it("respects disabled floors, overhead structures and a drop to another storey", () => {
  const { step } = scene([deck(3), { ...deck(3.6), isPresent: () => false }, prop(4), deck(8)]);
  expect(step(0, 4)).toBe(3);
  expect(step(0, 8)).toBe(8);
  expect(scene([prop(8)], -20).step(0, 8)).toBe(8);
});

it("carries the supporting height across an immediate bounce and a moving lift jump", () => {
  const { step, player } = scene([deck(5), { ...prop(5.8), bounce: 1.8 }]);
  expect(step(0, 5.8, true, true)).toBe(5);
  expect(step(1, 8, true)).toBe(5);
  expect(step(2, 5)).toBe(5);
  player.restY += 1.5;
  expect(step(2, 7.5, true)).toBe(6.5);
});
