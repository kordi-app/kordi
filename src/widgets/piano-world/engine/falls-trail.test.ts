import { beforeEach, expect, it } from "vitest";
import { CHIMES, enterFallsTrail, fallsLift, FLIGHTS, LIFT, LOOKOUT, stepFallsLift, SUMMIT, TRAIL_START } from "./falls-trail";
import { groundAt, idleInput } from "./physics";
import { createPlayerSim, jumpAndFall, walk } from "./player";
import { REGIONS } from "./regions";
import { TERRAINS } from "./terrains";
import { CAVE_PORTAL, WARP_STONES, warpArrival } from "./island";
import { terrainBlocked } from "./terrain";

beforeEach(() => enterFallsTrail(false));

it.each([20, 60])("walks the loop, plays the crossing and rides both ways at %i Hz", (hz) => {
  const sim = createPlayerSim({ ...TRAIL_START, z: TRAIL_START.z + 1, y: 0, set() {} });
  const motion = { phase: 0, amount: 0, emote: null, land: 0, stretch: 0, lean: 0, bank: 0 };
  const keys = idleInput();
  const region = REGIONS.hall;
  const env = { bounds: region.bounds!, island: TERRAINS.island, hallShore: true, course: null, props: [], players: [] };
  const dt = 1 / hz;
  const played: number[] = [];
  const events: string[] = [];
  let now = 0;
  function tick() {
    now += dt;
    walk(sim, keys, dt, env, motion);
    const { x, y, z } = sim.pos;
    const ground = groundAt(region, x, z, y);
    jumpAndFall(sim, motion, dt, ground, { pressed: false, held: false, buffer: 0 }, env);
    const event = stepFallsLift(sim.pos, !sim.airborne, dt, now);
    if (event) events.push(event);
    if (sim.solid !== ground.solid) {
      sim.solid = ground.solid;
      const piece = sim.solid === null ? null : env.island.solids[sim.solid];
      if (piece?.sound) played.push(piece.sound.midi);
    }
  }
  function wait(seconds: number) {
    for (let i = 0; i < seconds * hz; i++) tick();
  }
  function go(axis: "x" | "z", target: number) {
    const dir = Math.sign(target - sim.pos[axis]);
    keys.stickX = axis === "x" ? dir * 0.86 : 0;
    keys.stickZ = axis === "z" ? dir * 0.86 : 0;
    for (let i = 0; i < hz * 12 && dir * (target - sim.pos[axis]) > 0.24; i++) tick();
    keys.stickX = keys.stickZ = 0;
    wait(0.32);
    expect(Math.abs(sim.pos[axis] - target), JSON.stringify({ target, ...sim.pos })).toBeLessThan(0.35);
  }

  for (const { dx, landing } of FLIGHTS) {
    go(dx ? "x" : "z", dx ? landing.x : landing.z);
    expect(sim.pos.y).toBeCloseTo(landing.top, 1);
  }
  go("z", CHIMES[0].z);
  go("x", -66.8);
  expect(played).toEqual(CHIMES.map((c) => c.midi));
  go("z", -46.25);
  go("x", LIFT.x);
  go("z", LIFT.z);
  wait(5);
  expect(sim.pos.y).toBeCloseTo(LIFT.low);
  expect(events).toEqual(["unlock", "start", "arrive"]);
  go("z", -39);
  go("z", LIFT.z);
  wait(6);
  expect(sim.pos.y).toBeCloseTo(SUMMIT);
  go("z", -46.25);
  expect(events).toEqual(["unlock", "start", "arrive", "start", "arrive"]);

  // The same route works in reverse, with the harp balcony as a detour.
  go("x", -66.55);
  go("z", CHIMES[0].z);
  go("x", FLIGHTS[3].landing.x);
  expect(played.slice(8)).toEqual(CHIMES.map((c) => c.midi).reverse());
  go("z", FLIGHTS[3].landing.z);
  for (let i = FLIGHTS.length - 1; i > 0; i--) {
    const { x, z } = FLIGHTS[i - 1].landing;
    if (FLIGHTS[i].dx) go("x", x);
    else go("z", z);
  }
  go("x", LOOKOUT.x);
  expect(sim.pos.y).toBeCloseTo(LOOKOUT.top);
  expect(played.at(-1)).toBe(84);
  go("x", TRAIL_START.x);
  go("z", TRAIL_START.z + 1);
  expect(sim.pos.y).toBeCloseTo(0);
});

it("keeps the masonry solid and the way beneath the wood open", () => {
  const stone = FLIGHTS[0].steps.at(-1)!;
  const wood = FLIGHTS[1].steps[5];
  expect(terrainBlocked(TERRAINS.island, stone.x, stone.z, 0)).toBe(true);
  expect(terrainBlocked(TERRAINS.island, wood.x, wood.z, 0)).toBe(false);
});

it("guards the edge of the bridge without blocking the tunnel or a jump off the lift", () => {
  const key = CHIMES[4];
  const terrain = TERRAINS.island;
  expect(terrainBlocked(terrain, key.x, key.z + 1, key.top)).toBe(true);
  expect(terrainBlocked(terrain, key.x, key.z + 1, 0)).toBe(false);
  enterFallsTrail(true);
  const pos = { ...LIFT, y: LIFT.low };
  for (let i = 0; i < 30; i++) stepFallsLift(pos, true, 0.05, i / 20);
  expect(fallsLift.direction).toBe(1);
  const before = pos.y;
  stepFallsLift(pos, false, 0.05, 1.5);
  expect(fallsLift.direction).toBe(0);
  expect(pos.y).toBe(before);
  expect(groundAt(REGIONS.hall, pos.x, pos.z, pos.y).height).toBe(LIFT.low);
});

it("leaves the two cave approaches and the warp arrival open, with no lift from below at first", () => {
  const warp = warpArrival(WARP_STONES.find((s) => s.id === "falls")!);
  for (const point of [CAVE_PORTAL, warp, { x: -75, z: -45.45 }]) {
    expect(terrainBlocked(TERRAINS.island, point.x, point.z, 0)).toBe(false);
    expect(groundAt(REGIONS.hall, point.x, point.z, 0).height).toBe(0);
  }
  const pos = { ...LIFT, y: LIFT.low };
  for (let i = 0; i < 100; i++) stepFallsLift(pos, true, 0.05, i / 20);
  expect(fallsLift.unlocked).toBe(false);
  expect(pos.y).toBe(LIFT.low);
});
