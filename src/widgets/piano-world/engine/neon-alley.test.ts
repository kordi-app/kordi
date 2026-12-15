import { beforeEach, describe, expect, it } from "vitest";
import { ALLEY_KEYS, ALLEY_ROOF, ALLEY_X, alleyCatPose, alleyRun, enterNeonAlley, stepNeonAlley } from "./neon-alley";
import { groundAt, idleInput } from "./physics";
import { createPlayerSim, jumpAndFall, walk } from "./player";
import { REGIONS } from "./regions";
import { TERRAINS } from "./terrains";

beforeEach(enterNeonAlley);

describe("record shop back alley", () => {
  it("reacts to any key in any order without retriggering while standing still", () => {
    const pad = ALLEY_KEYS[3];
    expect(stepNeonAlley({ ...pad, y: 0.8 }, false, 0, 0).hit).toBe(-1);
    expect(stepNeonAlley({ ...pad, y: 0 }, true, 1, 0.016).hit).toBe(3);
    expect(stepNeonAlley({ ...pad, y: 0 }, true, 1.1, 0.016).hit).toBe(-1);
    expect(stepNeonAlley({ ...ALLEY_KEYS[1], y: 0 }, true, 1.2, 0.016).hit).toBe(1);
    expect(alleyRun.openedAt).toBe(1);
    expect(alleyRun.lastStrike).toBe(1.2);
  });

  it("waits for the player before climbing, then settles in the hideout", () => {
    const start = { ...ALLEY_KEYS[3], y: 0 };
    stepNeonAlley(start, true, 1, 0);
    const door = { x: 11.65, y: 0, z: -10.7 };
    for (let frame = 0; frame < 150; frame++) stepNeonAlley(door, true, 2 + frame / 60, 1 / 60);
    expect(alleyRun.catLeg).toBe(1);
    expect(alleyRun.catMoving).toBe(false);
    expect(alleyRun.catDistance).toBeCloseTo(1.17);
    const threshold = { x: ALLEY_X, y: 0, z: -11.9 };
    for (let frame = 0; frame < 220; frame++) {
      const before = alleyCatPose();
      stepNeonAlley(threshold, true, 5 + frame / 60, 1 / 60);
      const after = alleyCatPose();
      expect(Math.abs(after.y - before.y)).toBeLessThan(.025);
      if (after.y > .5 && after.y < 1.7) expect(after.pitch).toBeLessThan(-.4);
    }
    expect(alleyRun.catLeg).toBe(3);
    expect(alleyCatPose().y).toBeCloseTo(ALLEY_ROOF.top);
  });

  it("physically blocks a closed shutter, then lets you walk all the way onto the roof", () => {
    const region = REGIONS.neon;
    const input = idleInput();
    const sim = createPlayerSim({ x: ALLEY_X, y: 0, z: -11.35, set() {} });
    const motion = { phase: 0, amount: 0, emote: null, land: 0, stretch: 0, lean: 0, bank: 0 };
    const env = { bounds: region.bounds!, island: TERRAINS.neon, course: null, props: [], players: [] };
    const dt = 1 / 60;
    let now = 0;
    let discoveries = 0;
    const tick = () => {
      now += dt;
      walk(sim, input, dt, env, motion);
      const ground = groundAt(region, sim.pos.x, sim.pos.z, sim.pos.y);
      jumpAndFall(sim, motion, dt, ground, { pressed: false, held: false, buffer: 0 }, env);
      if (stepNeonAlley(sim.pos, !sim.airborne, now, dt).roof) discoveries++;
    };
    input.stickZ = -0.72;
    for (let i = 0; i < 60; i++) tick();
    expect(sim.pos.z).toBeGreaterThan(-12.65);
    stepNeonAlley({ ...ALLEY_KEYS[0], y: 0 }, true, now, dt);
    for (let i = 0; i < 270 && sim.pos.z > -19; i++) tick();
    expect(sim.pos.z).toBeLessThanOrEqual(-19);
    expect(sim.pos.y).toBeCloseTo(ALLEY_ROOF.top);
    expect(discoveries).toBe(1);
    enterNeonAlley();
    expect(alleyRun.shutter).toBe(0);
  });
});
