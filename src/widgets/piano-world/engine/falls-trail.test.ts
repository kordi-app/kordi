import { beforeEach, expect, it } from "vitest";
import { enterFallsTrail, advanceFallsLift, rideFallsLift, moveLiftRider, stepLiftPads, liftPads, fallsLift, type LiftChannel } from "./falls-lift";
import { CHIMES, FLIGHTS, LIFT, LOOKOUT, SUMMIT, TRAIL_START } from "./falls-trail";
import { groundAt, idleInput, JUMP_BUFFER } from "./physics";
import { createPlayerSim, jumpAndFall, walk } from "./player";
import { REGIONS } from "./regions";
import { TERRAINS } from "./terrains";
import { CAVE_PORTAL, WARP_STONES, warpArrival } from "./island";
import { terrainBlocked } from "./terrain";

beforeEach(() => enterFallsTrail(false));

function stepFallsLift(pos: { x: number; y: number; z: number }, grounded: boolean, dt: number, now: number, channel: LiftChannel | null = null) {
  advanceFallsLift(channel, now * 1000);
  return stepLiftPads(pos, grounded, dt, now, rideFallsLift(pos, grounded));
}

function trailWalker(hz: number, start: { x: number; y: number; z: number }) {
  const sim = createPlayerSim({ ...start, set() {} });
  const motion = { phase: 0, amount: 0, emote: null, land: 0, stretch: 0, lean: 0, bank: 0 };
  const keys = idleInput();
  const region = REGIONS.hall;
  const env = { bounds: region.bounds!, island: TERRAINS.island, hallShore: true, course: null, props: [], players: [] };
  const dt = 1 / hz;
  const played: number[] = [];
  const events: string[] = [];
  let now = 0;
  function tick(pressed = false, held = false) {
    now += dt;
    advanceFallsLift(null, now * 1000);
    const aboard = moveLiftRider(sim);
    walk(sim, keys, dt, env, motion);
    const { x, y, z } = sim.pos;
    const ground = groundAt(region, x, z, y);
    jumpAndFall(sim, motion, dt, ground, { pressed, held, buffer: JUMP_BUFFER }, env);
    const event = stepLiftPads(sim.pos, !sim.airborne, dt, now, aboard);
    if (event) events.push(event);
    if (sim.solid !== ground.solid) {
      sim.solid = ground.solid;
      const piece = sim.solid === null ? null : env.island.solids[sim.solid];
      if (piece?.sound) played.push(piece.sound.midi);
    }
    return aboard;
  }
  return { sim, keys, played, events, tick };
}

it.each([20, 60])("walks the loop, plays the crossing and rides both ways at %i Hz", (hz) => {
  const { sim, keys, played, events, tick } = trailWalker(hz, { ...TRAIL_START, z: TRAIL_START.z + 1, y: 0 });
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

it("climbs every flight smoothly through each tread and the upper landing", () => {
  for (const flight of FLIGHTS) {
    const { dx, dz, steps } = flight;
    const slope = (steps[1].top - steps[0].top) / 0.5;
    for (let i = -5; i <= (steps.length - 0.5) * 10; i++) {
      const distance = i / 20;
      const x = flight.x + dx * distance;
      const z = flight.z + dz * distance;
      const expected = flight.top + slope * (distance + 0.25);
      const floor = groundAt(REGIONS.hall, x, z, expected);
      expect(floor.height, `at ${x}, ${z}`).toBeCloseTo(expected, 3);
    }
  }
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
  enterFallsTrail(true, { startedAt: -5000, toTop: false });
  const pos = { ...LIFT, y: LIFT.low };
  for (let i = 0; i < 30; i++) stepFallsLift(pos, true, 0.05, i / 20);
  expect(fallsLift.direction).toBe(1);
  const before = pos.y;
  stepFallsLift(pos, false, 0.05, 1.5);
  expect(fallsLift.direction).toBe(1);
  expect(fallsLift.y).toBeGreaterThan(before);
  expect(pos.y).toBe(before);
  stepFallsLift(pos, false, 0.05, 5);
  expect(fallsLift.y).toBe(SUMMIT);
  expect(groundAt(REGIONS.hall, pos.x, pos.z, pos.y).height).toBe(LIFT.low);
});

it("leaves the two cave approaches and the warp arrival open, and lets the lower switch call the empty car", () => {
  const warp = warpArrival(WARP_STONES.find((s) => s.id === "falls")!);
  for (const point of [CAVE_PORTAL, warp, { x: -75, z: -45.45 }]) {
    expect(terrainBlocked(TERRAINS.island, point.x, point.z, 0)).toBe(false);
    expect(groundAt(REGIONS.hall, point.x, point.z, 0).height).toBe(0);
  }
  const pos = { ...LIFT, y: LIFT.low };
  for (let i = 0; i < 100; i++) stepFallsLift(pos, true, 0.05, i / 20);
  expect(fallsLift.y).toBe(LIFT.low);
  expect(fallsLift.direction).toBe(0);
  expect(pos.y).toBe(LIFT.low);
});

it.each([20, 60, 120])("keeps the lower caller on the switch until the deck docks at %i Hz", (hz) => {
  const { sim, tick, events } = trailWalker(hz, { x: LIFT.x, y: LIFT.low, z: LIFT.z });
  let faded = false;
  for (let i = 0; i < 5 * hz; i++) {
    expect(tick()).toBe(false);
    const { x, y, z } = sim.pos;
    expect(sim.airborne).toBe(false);
    expect(y).toBeLessThanOrEqual(LIFT.low);
    expect([x, z]).toEqual([LIFT.x, LIFT.z]);
    if (fallsLift.direction < 0 && fallsLift.y - y < 3) expect(liftPads.deckOpacity).toBe(0);
    if (liftPads.deckOpacity > 0 && liftPads.deckOpacity < 1) faded = true;
  }
  expect(faded).toBe(true);
  expect(events).toEqual(["call"]);
  expect(fallsLift.y).toBe(LIFT.low);
  expect(sim.pos.y).toBeCloseTo(LIFT.low);
  expect(liftPads.deckOpacity).toBe(1);
});

it("keeps the deck solid for passengers and visible to spectators during docking", () => {
  const trip = { startedAt: 1000, toTop: false };
  enterFallsTrail(true, trip, 1000);
  const rider = { x: LIFT.x, y: SUMMIT, z: LIFT.z };
  stepFallsLift(rider, true, .05, 4.3);
  expect(rider.y).toBe(fallsLift.y);
  expect(rider.y).toBeLessThan(2);
  expect(liftPads.deckOpacity).toBe(1);
  stepLiftPads({ ...rider, x: LIFT.x + 4, y: 0 }, true, .05, 4.3, false);
  expect(liftPads.deckOpacity).toBe(1);
});

it("waits for channel authority, carries passengers and continues after someone jumps off", () => {
  const calls: number[] = [];
  const channel = { trip: { startedAt: 0, toTop: true }, request: (n: number) => calls.push(n) };
  const rider = { ...LIFT, y: SUMMIT };
  for (let i = 0; i < 20; i++) stepFallsLift(rider, true, .05, i / 20, channel);
  expect(calls).toEqual([0]);
  expect(fallsLift.y).toBe(SUMMIT);
  channel.trip = { startedAt: 1000, toTop: false };
  expect(stepFallsLift(rider, true, .05, 1, channel)).toBe("start");
  stepFallsLift(rider, true, .05, 2.8, channel);
  const mid = (SUMMIT + LIFT.low) / 2;
  expect(rider.y).toBeCloseTo(mid);
  stepFallsLift(rider, false, .05, 3, channel);
  expect(fallsLift.y).toBeLessThan(mid);
  expect(rider.y).toBeCloseTo(mid);

  // A fresh socket with a mid-trip welcome must not drag a player standing
  // at the old departure point into the shaft.
  enterFallsTrail(false);
  const late = { ...LIFT, y: SUMMIT };
  stepFallsLift(late, true, .05, 2.8, channel);
  expect(late.y).toBe(SUMMIT);
  expect(fallsLift.y).toBeCloseTo(mid);

  // A new observer sees a moving car immediately, without being pulled onto it.
  enterFallsTrail(false);
  const observer = { ...LIFT, y: LIFT.low };
  stepFallsLift(observer, true, .05, 2.8, channel);
  expect(fallsLift.y).toBeCloseTo(mid);
  expect(observer.y).toBe(LIFT.low);
  stepFallsLift(observer, false, .05, 5, channel);
  expect(fallsLift.y).toBe(LIFT.low);
  const top = { ...LIFT, y: SUMMIT };
  for (let i = 0; i < 20; i++) stepFallsLift(top, true, .05, 6 + i / 20, channel);
  expect(calls).toEqual([0]);
  expect(fallsLift.y).toBe(LIFT.low);
  for (let i = 0; i < 20; i++) stepFallsLift(observer, true, .05, 7 + i / 20, channel);
  expect(calls).toEqual([0, 1000]);
});

it("presses both switches and waits at the first stop before serving the queued call", () => {
  const low = { ...LIFT, y: LIFT.low };
  const high = { x: LIFT.x, z: LIFT.upperPadZ, y: SUMMIT };
  for (let i = 0; i < 5; i++) stepFallsLift(low, true, .05, 1 + i * .05);
  expect(liftPads.lower).toBeGreaterThan(.95);
  const first = fallsLift.trip.startedAt;
  for (let i = 0; i < 6; i++) stepFallsLift(high, true, .05, 2 + i * .05);
  expect(liftPads.upper).toBeGreaterThan(.95);
  expect(fallsLift.direction).toBe(-1);
  expect(fallsLift.trip.startedAt).toBe(first);
  const arrival = first + LIFT.durationMs;
  const next = arrival + LIFT.dwellMs;
  expect(fallsLift.trip.nextAt).toBe(next);
  advanceFallsLift(null, arrival);
  expect(fallsLift.y).toBe(LIFT.low);
  advanceFallsLift(null, next - 1);
  expect(fallsLift.y).toBe(LIFT.low);
  advanceFallsLift(null, next + LIFT.durationMs / 2);
  expect(fallsLift.y).toBeCloseTo((LIFT.low + SUMMIT) / 2);
  advanceFallsLift(null, next + LIFT.durationMs);
  expect(fallsLift.y).toBe(SUMMIT);
  expect(fallsLift.trip.nextAt).toBeUndefined();
});

it.each([20, 60, 120])("keeps full and short jumps relative to either moving deck at %i Hz", (hz) => {
  for (const held of [true, false]) {
    function arc(toTop?: boolean) {
      enterFallsTrail(true, toTop === undefined ? undefined : { startedAt: -1000, toTop });
      const moving = toTop !== undefined;
      const { tick, sim } = trailWalker(hz, moving ? { ...LIFT, y: fallsLift.y } : { ...TRAIL_START, z: -32, y: 0 });
      const heights: number[] = [];
      for (let i = 0; i < hz; i++) {
        tick(i === 0, held);
        const floor = moving ? fallsLift.y : 0;
        heights.push(sim.pos.y - floor);
        expect(sim.restY).toBeCloseTo(floor, 6);
        if (!sim.airborne) break;
      }
      expect(sim.airborne).toBe(false);
      expect(heights.at(-1)).toBeCloseTo(0);
      return heights;
    }
    const flat = arc();
    expect(Math.max(...flat)).toBeGreaterThan(held ? 1 : 0.25);
    for (const moving of [arc(true), arc(false)]) {
      expect(moving).toHaveLength(flat.length);
      moving.forEach((height, i) => expect(height).toBeCloseTo(flat[i], 6));
    }
  }
});

it("stops moving the jump with the deck when leaving its edge", () => {
  enterFallsTrail(true, { startedAt: -1000, toTop: true });
  const { sim, tick } = trailWalker(60, { ...LIFT, y: fallsLift.y });
  tick(true, true);
  const takeoff = sim.restY;
  sim.pos.x += LIFT.radius + 1;
  advanceFallsLift(null, 100);
  expect(moveLiftRider(sim)).toBe(false);
  expect(sim.restY).toBe(takeoff);
  expect(fallsLift.y).toBeGreaterThan(takeoff);
});

it.each([true, false])("jumping and leaving never change the car trajectory (up=%s)", (toTop) => {
  const trip = { startedAt: 1000, toTop };
  enterFallsTrail(true, trip, 1000);
  const pos = { ...LIFT, y: fallsLift.y };
  for (let i = 1; i <= 180; i++) {
    advanceFallsLift(null, 1000 + i * 20);
    if (i === 32) pos.z += 3;
    rideFallsLift(pos, i < 30);
    const t = i / 180;
    expect(fallsLift.y).toBeCloseTo(LIFT.low + (SUMMIT - LIFT.low) * (toTop ? t : 1 - t));
  }
  expect(fallsLift.direction).toBe(0);
});
