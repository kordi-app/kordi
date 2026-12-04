import { describe, expect, it } from "vitest";
import { HALL_FRONT_PIER, HALL_PIER } from "./hall-pier";
import { HALL_FRONT_PIER_EDGES, HALL_PIER_EDGES } from "./hall-pier-physics";
import { INTERACTABLES } from "./interactables";
import { SPAWN } from "./layout";
import { ISLAND_BOUNDS } from "./island";
import { ISLAND_TERRAIN } from "./nature";
import { BODY_RADIUS, groundAt, idleInput } from "./physics";
import { createPlayerSim, jumpAndFall, walk } from "./player";
import { REGIONS } from "./regions";
import { terrainBlocked } from "./terrain";
import { SEA, SPLASH_STRENGTH, createWade, stepWade, waterLevelAt } from "./water";
import { WORLD_CONTRACT } from "./world-contract";

function walker(x: number, z: number) {
  const sim = createPlayerSim({ x, y: 0, z, set() {} });
  const motion = { phase: 0, amount: 0, emote: null, land: 0, stretch: 0, lean: 0, bank: 0 };
  const env = { bounds: ISLAND_BOUNDS, northPier: HALL_PIER_EDGES, southPier: HALL_FRONT_PIER_EDGES, island: ISLAND_TERRAIN, course: null, props: [], players: [] };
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

describe.each([
  { name: "north", pier: HALL_PIER, edges: HALL_PIER_EDGES, out: -1, coast: ISLAND_BOUNDS.zMin, id: "hallFishing" },
  { name: "front", pier: HALL_FRONT_PIER, edges: HALL_FRONT_PIER_EDGES, out: 1, coast: ISLAND_BOUNDS.zMax, id: "hallFrontFishing" },
])("$name beach pier", ({ pier, edges, out, coast, id }) => {
  it("walks from the shore onto boards above seawater, reaches fishing, then returns to land", () => {
    const { sim, advance } = walker(pier.x, pier.approachZ - out * 3);
    advance(0, out * 0.72, 5);
    const stop = INTERACTABLES.find(item => item.id === id)!;
    expect(sim.pos.z).toBeCloseTo(edges.tipZ - out * BODY_RADIUS);
    expect(Math.hypot(sim.pos.x - stop.x, sim.pos.z - stop.z)).toBeLessThan(stop.radius);
    expect(waterLevelAt(sim.pos.x, sim.pos.z)).toBe(SEA.level);
    expect(waterLevelAt(pier.x + Math.sin(pier.angle) * 0.66, pier.z + out * 2.96)).toBe(SEA.level);
    expect(sim.pos.y).toBeCloseTo(0.067);
    expect(sim.airborne).toBe(false);
    expect(Math.abs(sim.pos.z)).toBeLessThan(WORLD_CONTRACT.bounds.maxAbsZ);
    advance(0, -out * 0.72, 5);
    expect((sim.pos.z - pier.approachZ) * out).toBeLessThan(0);
    expect(sim.pos.y).toBeCloseTo(0);
  });

  it("keeps the coast limits beside the gangway and confines jumping players to the rails", () => {
    for (const side of [-1, 1]) {
      const outside = walker(pier.x + side * 4, coast - out);
      outside.advance(0, out, 1);
      expect(outside.sim.pos.z).toBe(coast);
      const onDeck = walker(pier.x, pier.z - out * 4);
      onDeck.advance(side, 0, 1, true);
      const rail = side < 0 ? edges.left + BODY_RADIUS : edges.right - BODY_RADIUS;
      expect(onDeck.sim.pos.x).toBeCloseTo(rail);
      expect((onDeck.sim.pos.z - coast) * out).toBeGreaterThan(0);
    }
  });

  it("keeps landing and standing on the boardwalk dry while the water beside it still splashes", () => {
    const wade = createWade();
    expect(waterLevelAt(pier.x, pier.z)).toBe(SEA.level);
    expect(stepWade(wade, pier.x, 0.067, pier.z, true, 0)).toBe(0);
    expect(stepWade(wade, pier.x, 0.067, pier.z + out, true, 3)).toBe(0);
    expect(stepWade(wade, edges.right + 1, 0, pier.z + out, true, 4)).toBe(SPLASH_STRENGTH);
  });

  it("places the rod rack beside the deck, leaving its middle accessible", () => {
    expect(terrainBlocked(ISLAND_TERRAIN, pier.x, pier.z, 0.067)).toBe(false);
    expect(terrainBlocked(ISLAND_TERRAIN, pier.x + Math.sin(pier.angle) * 0.76, pier.z, 0.067)).toBe(true);
    expect(groundAt(REGIONS.hall, pier.x, pier.z, 0).height).toBeCloseTo(0.067);
  });
});

it("allows a continuous walk down the front trail from the Grand Hall spawn", () => {
  const { sim, advance } = walker(SPAWN.x, SPAWN.z);
  advance(0, 0.72, 12);
  expect(sim.pos.z).toBeGreaterThan(HALL_FRONT_PIER.z);
  advance(0, -0.72, 12);
  expect(sim.pos.z).toBeLessThan(SPAWN.z);
});
