import { expect, it } from "vitest";
import { bays, citadelSolids, flights, KEEP, keepState, seals, ways } from "./citadel";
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
  expect(seals).toHaveLength(15);
});
it("keeps every switch and hiding place on reachable ground", () => {
  for (const p of [...Object.values(KEEP.switches), ...seals]) {
    expect(terrainBlocked(map, p.x, p.z, p.y), JSON.stringify(p)).toBe(false);
    expect(terrainGround(map, p.x, p.z, p.y).height, JSON.stringify(p)).toBeCloseTo(p.y);
  }
});
it("walks all flights on a continuous grade without head or rail collisions", () => {
  for (const { treads, dx, dz } of flights) {
    if (treads[0].way) continue;
    const a = treads[0];
    for (let i = 0; i <= treads.length * 5; i++) {
      const d = i * 0.1 - 0.5;
      const x = a.x + dx * d,
        z = a.z + dz * d,
        y = a.top + d * 0.5;
      expect(terrainBlocked(map, x, z, y), JSON.stringify({ x, z, y })).toBe(false);
      expect(terrainGround(map, x, z, y).height, JSON.stringify({ x, z, y })).toBeCloseTo(y, 2);
    }
  }
});
it("opens the gate, bridge and ship crossing only after the mechanisms finish", () => {
  try {
    for (const open of [false, true]) {
      for (const k of ways) keepState.progress[k] = Number(open);
      expect(terrainBlocked(map, 0, 34, 12)).toBe(!open);
      expect(terrainGround(map, 0, 10, 22).height === 22).toBe(open);
      expect(terrainGround(map, 26, -15, 32).height === 32).toBe(open);
      expect(terrainGround(map, -15, -33, 48).height > 45).toBe(open);
    }
  } finally {
    for (const k of ways) keepState.progress[k] = 0;
  }
});

it("keeps the masts and nave piers solid and the south descent clear", () => {
  expect(terrainBlocked(map, 0, -17.62, 32)).toBe(true);
  expect(terrainBlocked(map, 32, -12.5, 32)).toBe(true);
  expect(terrainBlocked(map, 49.65, -13, 32)).toBe(true);
  expect(terrainBlocked(map, 48, -13, 32)).toBe(false);
});
