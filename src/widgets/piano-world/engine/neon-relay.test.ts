import { beforeEach, describe, expect, it } from "vitest";
import { RELAYS, enterNeonRelay, neonRelayRun, relayStation, stepNeonRelay, type NeonRelayEvent } from "./neon-relay";
import { groundAt, idleInput } from "./physics";
import { createPlayerSim, jumpAndFall, walk } from "./player";
import { REGIONS } from "./regions";
import { TERRAINS } from "./terrains";

beforeEach(enterNeonRelay);

describe("Pirate FM rooftop relays", () => {
  it("preserves progress after a miss and broadcasts only once until the first pad starts a replay", () => {
    expect(stepNeonRelay(2, 0)).toBeNull();
    expect(stepNeonRelay(1, 1)).toEqual({ kind: "tuned", station: 1 });
    expect(stepNeonRelay(1, 2)).toBeNull();
    expect(stepNeonRelay(null, 3)).toBeNull();
    expect(stepNeonRelay(3, 4)).toBeNull();
    expect(stepNeonRelay(2, 5)).toEqual({ kind: "tuned", station: 2 });
    expect(stepNeonRelay(3, 6)).toEqual({ kind: "broadcast" });
    expect(stepNeonRelay(null, 7)).toBeNull();
    expect(stepNeonRelay(3, 8)).toBeNull();
    expect(neonRelayRun.broadcastAt).toBe(6);
    expect(stepNeonRelay(1, 9)).toEqual({ kind: "tuned", station: 1 });
    expect(neonRelayRun.broadcastAt).toBe(-Infinity);
    enterNeonRelay();
    expect(neonRelayRun.tuned).toBe(0);
  });

  it("climbs the stairs and clears both jumps at ordinary walking speed with a joystick", () => {
    const region = REGIONS.neon;
    const input = idleInput();
    const sim = createPlayerSim({ x: RELAYS[0].pad.x, y: 0, z: -9.1, set() {} });
    const motion = { phase: 0, amount: 0, emote: null, land: 0, stretch: 0, lean: 0, bank: 0 };
    const env = { bounds: region.bounds!, island: TERRAINS.neon, course: null, props: [], players: [] };
    const events: NeonRelayEvent[] = [];
    const dt = 1 / 60;
    let time = 0;
    function tick(jump = false) {
      time += dt;
      walk(sim, input, dt, env, motion);
      const ground = groundAt(region, sim.pos.x, sim.pos.z, sim.pos.y);
      jumpAndFall(sim, motion, dt, ground, { pressed: jump, held: true, buffer: 0.12 }, env);
      const station = !sim.airborne && ground.solid !== null ? relayStation(TERRAINS.neon.solids[ground.solid]) : null;
      const event = stepNeonRelay(station, time);
      if (event) events.push(event);
    }
    function steerTo(axis: "x" | "z", target: number, jumpFrom?: number) {
      const sign = Math.sign(target - sim.pos[axis]);
      input.stickX = axis === "x" ? sign * 0.72 : 0;
      input.stickZ = axis === "z" ? sign * 0.72 : 0;
      for (let i = 0; i < 180 && sign * (target - sim.pos[axis]) > 0.19; i++) {
        const jumping = jumpFrom !== undefined && sign * (sim.pos[axis] - jumpFrom) >= 0;
        if (jumping) jumpFrom = undefined;
        tick(jumping);
      }
      input.stickX = input.stickZ = 0;
      for (let i = 0; i < 22; i++) tick();
      expect(Math.abs(sim.pos[axis] - target)).toBeLessThan(0.35);
    }

    steerTo("z", RELAYS[0].pad.z);
    expect(events).toEqual([{ kind: "tuned", station: 1 }]);
    steerTo("x", RELAYS[1].pad.x, -7.95);
    expect(events.at(-1)).toEqual({ kind: "tuned", station: 2 });
    steerTo("z", RELAYS[2].pad.z, -15.22);
    steerTo("x", RELAYS[2].pad.x);
    expect(events).toHaveLength(3);
    expect(events.at(-1)).toEqual({ kind: "broadcast" });
    expect(sim.airborne).toBe(false);
  });
});
