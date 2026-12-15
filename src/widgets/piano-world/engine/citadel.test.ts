import { expect, it } from "vitest";
import { bays, cargo, citadelSolids, climbs, flights, freight, freightTrip } from "./citadel";
import { terrainBlocked, terrainGround } from "./terrain";
import { TERRAINS } from "./terrains";
import { REGIONS, arrivalPoint } from "./regions";
import { groundAt } from "./physics";

const map = TERRAINS.citadel;
it("lands at both thresholds and leaves headroom for the climb", () => {
  for (const [id, from] of [
    ["hall", "citadel"],
    ["citadel", "hall"],
  ] as const) {
    const p = arrivalPoint(id, from);
    expect(groundAt(REGIONS[id], p.x, p.z, p.y ?? 0).height).toBe(p.y ?? 0);
  }
  for (let z = -38; z >= -42.7; z -= 0.1) expect(terrainBlocked(TERRAINS.island, 0, z, 0)).toBe(false);
  expect(terrainBlocked(TERRAINS.island, 2.1, -42.5, 0)).toBe(true);
  expect(map.solids).toBe(citadelSolids);
  expect(bays.length).toBe(40);
});
it("keeps both ends of each ladder on reachable ground", () => {
  for (const p of climbs.flatMap(({ bottom, top }) => [bottom, { ...bottom, y: top }])) {
    expect(terrainBlocked(map, p.x, p.z, p.y), JSON.stringify(p)).toBe(false);
    expect(terrainGround(map, p.x, p.z, p.y).height, JSON.stringify(p)).toBeCloseTo(p.y);
  }
});
it("keeps all gallery entrances wide enough to enter and the floor solid behind them", () => {
  for (const { x, y, z, face } of bays) {
    for (const side of [-0.7, 0, 0.7]) {
      for (let d = -1.75; d <= 3.75; d += 0.25) {
        const at = z + face * d;
        const label = JSON.stringify({ x: x + side, y, z: at });
        expect(terrainGround(map, x + side, at, y).height, label).toBeCloseTo(y);
        // At the back, furniture and the adjoining tower occupy part of the room.
        if (d >= 0) expect(terrainBlocked(map, x + side, at, y), label).toBe(false);
      }
    }
  }
});

it("walks all flights on a continuous grade without head or rail collisions", () => {
  for (const { treads, dx, dz } of flights) {
    const a = treads[0];
    for (let i = 0; i <= treads.length * 5; i++) {
      const d = i * 0.1 - 0.5;
      for (const side of [-1, 0, 1]) {
        const x = a.x + dx * d + dz * side;
        const z = a.z + dz * d + dx * side;
        const y = a.top + d * 0.5;
        const label = JSON.stringify({ x, z, y });
        expect(terrainBlocked(map, x, z, y), label).toBe(false);
        expect(terrainGround(map, x, z, y).height, label).toBeCloseTo(y, 2);
      }
    }
  }
});
it("opens the gate, bridge, gangplank and postern on first entry", () => {
  for (const x of [-5, 5]) expect(terrainBlocked(map, x, 34, 12)).toBe(true);
  for (const x of [-2, 0, 2]) expect(terrainBlocked(map, x, 34, 12)).toBe(false);
  expect(terrainGround(map, 0, 10, 22).height).toBe(22);
  expect(terrainGround(map, 26, -15, 32).height).toBe(32);
  expect(terrainGround(map, -15, -33, 48).height).toBeGreaterThan(45);
});

it("runs the freight lift on world time without calls, including jumps and late arrivals", () => {
  const leg = freight.durationMs + freight.dwellMs;
  const start = leg * 2;
  const middle = start + freight.durationMs / 2;
  const rider = { x: freight.x, y: freight.low, z: freight.z };
  cargo.enterFallsTrail(true, undefined, start - 100);
  expect(cargo.fallsLift.y).toBe(freight.low);
  cargo.advanceFallsLift(null, start + 30);
  expect(cargo.rideFallsLift(rider, true)).toBe(true);
  cargo.advanceFallsLift(null, middle);
  expect(cargo.rideFallsLift(rider, false)).toBe(false);
  expect(cargo.fallsLift.y).toBe(32);
  // Correct an ahead-of-server local clock as soon as the channel joins.
  cargo.enterFallsTrail(true, undefined, middle + leg * 4);
  const channel = { trip: freightTrip(start), request: () => { throw new Error("Unexpected call"); } };
  cargo.advanceFallsLift(channel, middle);
  expect(cargo.fallsLift.y).toBe(32);
  expect(cargo.fallsLift.trip).toEqual({ startedAt: start, toTop: true });
  cargo.advanceFallsLift(null, start + leg - 1);
  expect(cargo.fallsLift.y).toBe(freight.high);
  expect(cargo.fallsLift.direction).toBe(0);
  expect(freightTrip(start + leg)).toEqual({ startedAt: start + leg, toTop: false });
  cargo.advanceFallsLift(null, middle + leg);
  expect(cargo.fallsLift.y).toBe(32);
  expect(cargo.fallsLift.direction).toBe(-1);
});

it("keeps the masts and nave piers solid and the south descent clear", () => {
  expect(terrainBlocked(map, 0, -17.62, 32)).toBe(true);
  expect(terrainBlocked(map, 32, -12.5, 32)).toBe(true);
  expect(terrainBlocked(map, 49.65, -13, 32)).toBe(true);
  expect(terrainBlocked(map, 49.1, -14, 32)).toBe(true);
  for (const x of [46.4, 47.1, 48, 48.2]) {
    for (let z = -15; z <= -12; z += 0.1) expect(terrainBlocked(map, x, z, 32)).toBe(false);
    for (const [z, y] of [[-10, 30], [-4.5, 27], [0, 24.5], [6, 22]]) {
      expect(terrainGround(map, x, z, 32).height).toBe(y);
      expect(terrainBlocked(map, x, z, y)).toBe(false);
    }
  }
});
