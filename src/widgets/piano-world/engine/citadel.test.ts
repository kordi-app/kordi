import { expect, it } from "vitest";
import { bays, cargo, citadelSolids, chambers, dockLamps, flights, freight, freightPosts, freightTrip } from "./citadel";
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
  expect(chambers.length).toBe(8);
});
it("keeps all gallery entrances wide enough to enter and the floor solid behind them", () => {
  for (const { x, y, z, face, depth } of bays) {
    for (const side of [-0.7, 0, 0.7]) {
      for (let d = -depth / 2 + 1.25; d <= depth / 2 + 0.75; d += 0.25) {
        const at = z + face * d;
        const label = JSON.stringify({ x: x + side, y, z: at });
        expect(terrainGround(map, x + side, at, y).height, label).toBeCloseTo(y);
        // At the back, furniture and the adjoining tower occupy part of the room.
        if (d >= 0) expect(terrainBlocked(map, x + side, at, y), label).toBe(false);
      }
    }
  }
});

it("walks the transverse aisles, the watchroom arcade and the east exit from customs", () => {
  const check = (x: number, y: number, z: number) => {
    const at = JSON.stringify({ x, y, z });
    expect(terrainBlocked(map, x, z, y), at).toBe(false);
    expect(groundAt(REGIONS.citadel, x, z, y).height, at).toBeCloseTo(y);
  };
  for (const { x, y, z, next } of bays) {
    if (!next) continue;
    for (const side of [-0.7, 0, 0.7]) {
      for (let i = 0; i <= 60; i++) check(x + i / 10, y, z + side);
    }
  }
  for (let z = -15; z >= -28; z -= 0.1) check(-56, 26, z);
  for (let x = -29; x <= -20; x += 0.1) check(x, 32, -5);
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
it("turns the approach around the salt store and keeps both lanes open", () => {
  expect(terrainBlocked(map, 0, 44, 12)).toBe(true);
  for (const x of [-9, -8, -7]) {
    for (let z = 28; z <= 51; z += 0.2) expect(terrainBlocked(map, x, z, 12)).toBe(false);
  }
  for (const [x, z, y] of [
    [-14, 36, 12],
    [-8, 28, 12],
    [-11, -10, 32],
    [-6, -14, 6],
    [26, -9, 28],
    [39, -23, 38],
  ]) {
    expect(terrainGround(map, x, z, y).height).toBe(y);
    expect(terrainBlocked(map, x, z, y)).toBe(false);
  }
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
  const channel = {
    trip: freightTrip(start),
    request: () => {
      throw new Error("Unexpected call");
    },
  };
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

it("keeps the masts and nave piers solid and the stairwell open", () => {
  expect(terrainBlocked(map, -8, -7.66, 32)).toBe(true);
  expect(terrainBlocked(map, -8, -15.7, 6)).toBe(true);
  expect(terrainBlocked(map, 34, -18, 28)).toBe(true);
  expect(terrainBlocked(map, 50, -15, 38)).toBe(true);
  for (const [x, z, y] of [
    [30.5, -16, 25],
    [39, 0, 38],
    [46, 0, 34],
    [51, 0, 30],
    [55, 0, 26],
    [55, 9, 22],
  ]) {
    expect(terrainGround(map, x, z, 40).height).toBe(y);
    expect(terrainBlocked(map, x, z, y)).toBe(false);
  }
});

it("keeps the freight pillars solid at both docks and the lamp posts solid under the ship", () => {
  for (const y of [freight.low, freight.high]) {
    for (const x of freightPosts) expect(terrainBlocked(map, x, freight.z, y)).toBe(true);
    expect(terrainBlocked(map, freight.x, freight.z, y)).toBe(false);
  }
  for (const [x, y, z] of dockLamps) expect(terrainBlocked(map, x, z, y)).toBe(true);
});
