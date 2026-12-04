import { describe, expect, it } from "vitest";
import { HALL_PIER } from "./hall-pier";
import { HALL_PIER_EDGES } from "./hall-pier-physics";
import { ISLAND_BOUNDS } from "./island";
import { ISLAND_TERRAIN } from "./nature";
import { BODY_RADIUS, groundAt, idleInput } from "./physics";
import { createPlayerSim, jumpAndFall, walk } from "./player";
import { REGIONS } from "./regions";
import { terrainBlocked } from "./terrain";
import { SEA, waterLevelAt } from "./water";
import { WORLD_CONTRACT } from "./world-contract";

function walker(x: number, z: number) {
  const sim = createPlayerSim({ x, y: 0, z, set() {} });
  const motion = { phase: 0, amount: 0, emote: null, land: 0, stretch: 0, lean: 0, bank: 0 };
  const env = { bounds: ISLAND_BOUNDS, northPier: HALL_PIER_EDGES, island: ISLAND_TERRAIN, course: null, props: [], players: [] };
  const input = idleInput();
  function advance(stickX: number, stickZ: number, seconds: number, jump = false) {
    input.stickX = stickX;
    input.stickZ = stickZ;
    for (let i = 0; i < Math.ceil(60 * seconds); i++) {
      walk(sim, input, 1 / 60, env, motion);
      const ground = groundAt(REGIONS.hall, sim.pos.x, sim.pos.z, sim.pos.y);
      jumpAndFall(sim, motion, 1 / 60, ground, { pressed: i === 0 && jump, held: true, buffer: 0.12 }, env);
    }
  }
  return { sim, advance };
}

describe("Grand Hall northern fishing pier", () => {
  it("walks from the shore across the old northern limit onto boards above seawater, then back to land", () => {
    const { sim, advance } = walker(HALL_PIER.x, HALL_PIER.approachZ + 3);
    advance(0, -0.72, 4.5);
    expect(sim.pos.z).toBeCloseTo(HALL_PIER_EDGES.tipZ + BODY_RADIUS);
    expect(waterLevelAt(sim.pos.x, sim.pos.z)).toBe(SEA.level);
    expect(sim.pos.y).toBeCloseTo(0.067);
    expect(sim.airborne).toBe(false);
    expect(Math.abs(sim.pos.z)).toBeLessThan(WORLD_CONTRACT.bounds.maxAbsZ);
    advance(0, 0.72, 4.5);
    expect(sim.pos.z).toBeGreaterThan(HALL_PIER.approachZ);
    expect(sim.pos.y).toBeCloseTo(0);
  });

  it("retains the old coast limits beside the gangway and keeps jumping players inside either rail", () => {
    for (const direction of [-1, 1]) {
      const outside = walker(HALL_PIER.x + direction * 4, ISLAND_BOUNDS.zMin + 1);
      outside.advance(0, -1, 1);
      expect(outside.sim.pos.z).toBe(ISLAND_BOUNDS.zMin);
      const pier = walker(HALL_PIER.x, HALL_PIER.z + 4);
      pier.advance(direction, 0, 1, true);
      const rail = direction < 0 ? HALL_PIER_EDGES.left + BODY_RADIUS : HALL_PIER_EDGES.right - BODY_RADIUS;
      expect(pier.sim.pos.x).toBeCloseTo(rail);
      expect(pier.sim.pos.z).toBeLessThan(ISLAND_BOUNDS.zMin);
    }
  });

  it("aligns the rod rack with the east side and leaves the center accessible", () => {
    expect(terrainBlocked(ISLAND_TERRAIN, HALL_PIER.x, HALL_PIER.z, 0.067)).toBe(false);
    expect(terrainBlocked(ISLAND_TERRAIN, HALL_PIER.x + 0.76, HALL_PIER.z, 0.067)).toBe(true);
    expect(groundAt(REGIONS.hall, HALL_PIER.x, HALL_PIER.z, 0).height).toBeCloseTo(0.067);
  });
});
