import { describe, expect, it } from "vitest";
import { DEEP_PIERS, HALL_FRONT_PIER, HALL_PIER } from "./hall-pier";
import { HALL_FRONT_PIER_EDGES, HALL_PIER_EDGES, onHallPierDeck } from "./hall-pier-physics";
import { HALL_WALK_BOUNDS, hallFishingCastAt, hallFishingDefault, isFishingWater } from "./hall-shore";
import { touchesFishingRock } from "./fishing-rocks";
import { SPAWN } from "./layout";
import { ISLAND_BOUNDS } from "./island";
import { ISLAND_TERRAIN } from "./nature";
import { BODY_RADIUS, groundAt, idleInput } from "./physics";
import { createPlayerSim, jumpAndFall, walk } from "./player";
import { REGIONS } from "./regions";
import { terrainBlocked } from "./terrain";
import { SEA, SPLASH_STRENGTH, createWade, seaDistance, stepWade, waterLevelAt } from "./water";
import { WORLD_CONTRACT } from "./world-contract";

function walker(x: number, z: number, players: { x: number; y?: number; z: number }[] = []) {
  const sim = createPlayerSim({ x, y: 0, z, set() {} });
  const motion = { phase: 0, amount: 0, emote: null, land: 0, stretch: 0, lean: 0, bank: 0 };
  const env = { bounds: HALL_WALK_BOUNDS, hallShore: true, island: ISLAND_TERRAIN, course: null, props: [], players };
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

it.each(DEEP_PIERS)("walks out to $id and back without jumping", pier => {
  const { outX, outZ, approachX, approachZ } = pier;
  const { sim, advance } = walker(approachX - outX * 2, approachZ - outZ * 2);
  advance(outX, outZ, 6);
  expect(sim.pos.x).toBeCloseTo(pier.x + outX * (pier.tip - BODY_RADIUS), 0);
  expect(sim.pos.z).toBeCloseTo(pier.z + outZ * (pier.tip - BODY_RADIUS), 0);
  expect(sim.pos.y).toBeCloseTo(.067);
  expect(onHallPierDeck(sim.pos.x, sim.pos.z)).toBe(true);
  expect(isFishingWater(false, sim.pos)).toBe(false);
  const rack = { x: pier.x - outZ * pier.rackOffset, z: pier.z + outX * pier.rackOffset };
  expect(terrainBlocked(ISLAND_TERRAIN, rack.x, rack.z, .067)).toBe(true);
  for (const heading of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const aim = hallFishingDefault(sim.pos.x, sim.pos.z, heading)!;
    expect(aim.site).toBe(pier.id === "deepFront" || pier.id === "deepEast" ? "front" : "north");
    expect(seaDistance(aim.targetX, aim.targetZ)).toBeGreaterThan(13);
    expect(touchesFishingRock({ x: aim.targetX, z: aim.targetZ }, .65)).toBe(false);
  }
  advance(-outX, -outZ, 6);
  expect((sim.pos.x - approachX) * outX + (sim.pos.z - approachZ) * outZ).toBeLessThan(0);
});

describe.each([
  { name: "north", pier: HALL_PIER, edges: HALL_PIER_EDGES, out: -1, coast: ISLAND_BOUNDS.zMin, site: "north" },
  { name: "front", pier: HALL_FRONT_PIER, edges: HALL_FRONT_PIER_EDGES, out: 1, coast: ISLAND_BOUNDS.zMax, site: "front" },
])("$name beach pier", ({ pier, edges, out, coast, site }) => {
  it("walks from the shore onto boards above seawater, reaches fishing, then returns to land", () => {
    const { sim, advance } = walker(pier.x, pier.approachZ - out * 3);
    advance(0, out * 0.72, 5);
    expect(Math.abs(sim.pos.z - (edges.tipZ - out * BODY_RADIUS))).toBeLessThan(0.075);
    expect(hallFishingCastAt(sim.pos.x, sim.pos.z, out > 0 ? 0 : Math.PI)?.site).toBe(site);
    expect(waterLevelAt(sim.pos.x, sim.pos.z)).toBe(SEA.level);
    expect(waterLevelAt(pier.x + Math.sin(pier.angle) * 0.66, pier.z + out * 2.96)).toBe(SEA.level);
    expect(sim.pos.y).toBeCloseTo(0.067);
    expect(sim.airborne).toBe(false);
    expect(Math.abs(sim.pos.z)).toBeLessThan(WORLD_CONTRACT.bounds.maxAbsZ);
    advance(0, -out * 0.72, 5);
    expect((sim.pos.z - pier.approachZ) * out).toBeLessThan(0);
    expect(sim.pos.y).toBeCloseTo(0);
  });

  it("walks to arbitrary beach edges, casts seaward from sand and turns away to leave", () => {
    for (const offset of [-10.7, 13.25]) {
      const crowd: { x: number; z: number }[] = [];
      const { sim, advance } = walker(pier.x + offset, coast - out * 0.5, crowd);
      advance(0, out * .72, 4);
      expect((sim.pos.z - coast) * out).toBeGreaterThan(7);
      expect(sim.pos.y).toBeCloseTo(0);
      const at = { x: sim.pos.x, z: sim.pos.z };
      crowd.push(at, at);
      advance(0, 0, 1);
      expect(sim.pos.x).toBeCloseTo(at.x);
      expect(sim.pos.z).toBeCloseTo(at.z);
      const aim = hallFishingCastAt(sim.pos.x, sim.pos.z, out > 0 ? 0.14 : Math.PI - 0.14);
      expect(aim?.site).toBe(site);
      expect(waterLevelAt(aim!.targetX, aim!.targetZ)).toBe(SEA.level);
      expect(hallFishingCastAt(sim.pos.x, sim.pos.z, out < 0 ? 0 : Math.PI)).toBeNull();
      advance(0, -out * 0.72, 3);
      expect((sim.pos.z - coast) * out).toBeLessThan(0);
    }
  });

  it("keeps landing and standing on the boardwalk dry while the water beside it still splashes", () => {
    const wade = createWade();
    expect(waterLevelAt(pier.x, pier.z)).toBe(SEA.level);
    expect(stepWade(wade, pier.x, 0.067, pier.z, true, 0)).toBe(0);
    expect(stepWade(wade, pier.x, 0.067, pier.z + out, true, 3)).toBe(0);
    expect(stepWade(wade, edges.platformRight - 1, 0.067, pier.z + out, true, 3)).toBe(0);
    expect(stepWade(wade, edges.platformRight + 1, 0, pier.z + out, true, 4)).toBe(SPLASH_STRENGTH);
  });

  it("lets anglers choose any x position across the deck and cross a crowded aisle", () => {
    const stations = [-3.14, -0.82, 1.23, 3.06].map(dx => ({ x: pier.x + dx, z: pier.z + out * 0.95 }));
    for (const spot of stations) {
      const players = stations.filter(other => other !== spot);
      players.push({ x: pier.x, z: (coast + edges.platformZ) / 2 });
      const { sim, advance } = walker(pier.x, pier.approachZ - out, players);
      advance(0, out * 0.72, Math.abs(pier.z - out - sim.pos.z) / 4.2);
      advance(0, 0, 0.25);
      const side = Math.sign(spot.x - pier.x);
      advance(side * 0.72, 0, Math.abs(spot.x - pier.x) / 4.2);
      advance(0, 0, 0.25);
      advance(0, out * 0.72, 0.46);
      advance(0, 0, 0.25);
      expect(Math.hypot(sim.pos.x - spot.x, sim.pos.z - spot.z)).toBeLessThan(0.4);
      const cast = hallFishingCastAt(sim.pos.x, sim.pos.z, out > 0 ? 0 : Math.PI);
      expect(cast?.site).toBe(site);
      expect(cast?.targetX).toBeCloseTo(sim.pos.x);
      expect(hallFishingCastAt(sim.pos.x, sim.pos.z, out < 0 ? 0 : Math.PI)).toBeNull();
      expect(sim.airborne).toBe(false);
      expect(sim.pos.y).toBeCloseTo(0.067);
      // Replicated arrivals at our exact position must never knock a fishing player into another lane.
      const at = { x: sim.pos.x, z: sim.pos.z };
      players.push(at, at, at);
      advance(0, 0, 2);
      expect(sim.pos.x).toBeCloseTo(at.x);
      expect(sim.pos.z).toBeCloseTo(at.z);
    }
  });

  it("stops a returning angler at the back of a wing until they rejoin the gangway", () => {
    const side = -Math.sign(Math.sin(pier.angle));
    const wing = (pier.width + pier.platformWidth) / 4;
    const { sim, advance } = walker(pier.x + side * wing, pier.z);
    advance(0, -out, 1.4);
    expect(sim.pos.x).toBeCloseTo(pier.x + side * wing);
    expect(Math.abs(sim.pos.z - (edges.platformZ + out * BODY_RADIUS))).toBeLessThan(0.14);
    advance(-side * 0.72, 0, 0.8);
    advance(0, -out * 0.72, 4);
    expect((sim.pos.z - pier.approachZ) * out).toBeLessThan(0);
  });

  it("places the rod rack beside the deck, leaving its middle accessible", () => {
    expect(terrainBlocked(ISLAND_TERRAIN, pier.x, pier.z, 0.067)).toBe(false);
    expect(terrainBlocked(ISLAND_TERRAIN, pier.x + Math.sin(pier.angle) * pier.rackOffset, pier.z, 0.067)).toBe(true);
    expect(groundAt(REGIONS.hall, pier.x, pier.z, 0).height).toBeCloseTo(0.067);
  });
});

it("retains the ordinary player collision response ashore outside either boardwalk", () => {
  const x = HALL_FRONT_PIER.x, z = HALL_FRONT_PIER.approachZ - 2;
  const { sim, advance } = walker(x, z, [{ x, z: z + 0.2 }]);
  advance(0, 0, 0.4);
  expect(sim.pos.z).toBeLessThan(z - 0.4);
});

it("allows a continuous walk down the front trail from the Grand Hall spawn", () => {
  const { sim, advance } = walker(SPAWN.x, SPAWN.z);
  advance(0, 0.72, 12);
  expect(sim.pos.z).toBeGreaterThan(HALL_FRONT_PIER.z);
  advance(0, -0.72, 12);
  expect(sim.pos.z).toBeLessThan(SPAWN.z);
});

it.each([
  { site: "front", route: [["z", 30], ["x", 8], ["z", 47]] as const, heading: 0 },
  { site: "north", route: [["x", 18], ["z", -63], ["x", 9.5], ["z", -77]] as const, heading: Math.PI },
])("walks normally from spawn to an unmarked $site shore and aims at seawater", ({ site, route, heading }) => {
  const { sim, advance } = walker(SPAWN.x, SPAWN.z);
  for (const [axis, target] of route) {
    const delta = target - sim.pos[axis];
    const input = Math.sign(delta) * 0.72;
    advance(axis === "x" ? input : 0, axis === "z" ? input : 0, Math.abs(delta) / 4.2);
    advance(0, 0, 0.3);
    expect(sim.pos[axis]).toBeCloseTo(target, 0);
  }
  expect(sim.pos.y).toBeCloseTo(0);
  expect(hallFishingCastAt(sim.pos.x, sim.pos.z, heading)?.site).toBe(site);
});

it("opens both sides of the broad front gangway and both outer corners of its eight-deep casting deck", () => {
  const pier = HALL_FRONT_PIER;
  expect(pier.platformWidth).toBe(18);
  expect(pier.tip - pier.platformStart).toBe(8);
  expect(pier.width).toBe(8);
  expect([HALL_PIER.platformWidth, HALL_PIER.width]).toEqual([9.4, 4.6]);

  const anglers = [-8, -5, -2, 1, 4, 8].map(dx => ({ x: pier.x + dx, z: 51.8 }));
  for (const side of [-1, 1]) {
    const { sim, advance } = walker(pier.x + side * 3.0, pier.approachZ - 0.9, anglers);
    advance(0, 0.72, 1.35);
    expect(sim.pos.y).toBeCloseTo(0.067);
    advance(0, 0.72, 1.50);
    advance(0, 0, 0.25);
    expect(sim.pos.z).toBeGreaterThan(47);
    advance(0.72 * side, 0, 1.18);
    advance(0, 0, 0.25);
    expect(Math.abs(sim.pos.x - pier.x)).toBeGreaterThan(7.8);
    advance(0, 0.72, 0.78);
    advance(0, 0, 0.25);
    const aim = hallFishingCastAt(sim.pos.x, sim.pos.z, 0);
    expect(sim.pos.y).toBeCloseTo(0.067);
    expect(aim?.site).toBe("front");
    expect(waterLevelAt(aim!.targetX, aim!.targetZ)).toBe(SEA.level);
    // A rod four units from the back cannot throw through the expanded terrace.
    expect(hallFishingCastAt(pier.x + side * 7.7, 46.4, 0)).toBeNull();
    advance(0, -0.72, 0.8);
    advance(-0.72 * side, 0, 1.2);
    advance(0, -0.72, 3.6);
    expect(sim.pos.z).toBeLessThan(pier.approachZ);
    expect(sim.pos.y).toBeCloseTo(0);
  }
});
