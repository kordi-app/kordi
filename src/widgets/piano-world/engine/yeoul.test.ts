import { describe, expect, it } from "vitest";
import { interactablesIn } from "./interactables";
import { BODY_RADIUS, groundAt, resolveCircles } from "./physics";
import { REGIONS, arrivalPoint, PORTAL_RADIUS } from "./regions";
import { terrainBlocked, terrainDepenetrate } from "./terrain";
import { TERRAINS } from "./terrains";
import { bankHeight, bridgeTop, creekZ, villageTerrain, villageTrees, worktables } from "./yeoul";

describe("the village beyond the drum valley", () => {
  const shops = interactablesIn("yeoul");
  const people = shops.map(({ x, z, solid }) => ({ x, z, radius: solid }));

  it("keeps the crossroads open without shop prompts or collision pushes", () => {
    // Follow the bridge straight north, both edges of the meadow trail, and the village street.
    for (let i = 0; i <= 100; ++i) {
      const t = i / 100;
      for (const [x, z] of [
        [0, -10 * t],
        [4 * t - 1.45, -18 * t],
        [4 * t + 1.45, -18 * t],
        [-8 * t, 0],
        [6 * t, -0.39 * t], // Stop just before the barrels outside the pharmacy.
      ]) {
        expect(terrainBlocked(villageTerrain, x, z, bankHeight(x, z)), `blocked at (${x}, ${z})`).toBe(false);
        expect(resolveCircles(x, z, BODY_RADIUS, people).normal).toBeNull();
        for (const shop of shops) {
          expect(Math.hypot(x - shop.x, z - shop.z)).toBeGreaterThan(shop.radius);
        }
      }
    }
  });

  it("blocks the worktables and keeps both approaches from the square clear", () => {
    for (const { x, z } of Object.values(worktables)) {
      expect(terrainBlocked(villageTerrain, x, z, bankHeight(x, z))).toBe(true);
    }
    for (const shop of shops) {
      const distance = Math.hypot(shop.x, shop.z);
      const reach = (shop.solid + BODY_RADIUS + shop.radius) / 2;
      for (let step = 0; step <= 20; ++step) {
        const t = (1 - reach / distance) * step / 20;
        const x = shop.x * t, z = shop.z * t;
        expect(terrainBlocked(villageTerrain, x, z, bankHeight(x, z)), `blocked at (${x}, ${z})`).toBe(false);
        expect(resolveCircles(x, z, BODY_RADIUS, people).normal).toBeNull();
      }
    }
  });

  it("keeps the statue path, forest fork and both arrivals clear", () => {
    expect(arrivalPoint("yeoul", "meadow")).toMatchObject({ x: 4, z: -14.5 });
    const portal = REGIONS.hall.portals.find((p) => p.to === "yeoul")!;
    for (let z = -18; z >= -37; z -= 0.1) expect(terrainBlocked(TERRAINS.island, 76, z, 0)).toBe(false);
    for (let x = 76; x <= portal.x; x += 0.1) expect(terrainBlocked(TERRAINS.island, x, portal.z, 0)).toBe(false);
    for (const [id, previous] of [
      ["hall", "yeoul"],
      ["yeoul", "hall"],
      ["yeoul", "meadow"],
      ["meadow", "yeoul"],
    ] as const) {
      const { x, z, y = 0 } = arrivalPoint(id, previous);
      const gate = REGIONS[id].portals.find((p) => p.to === previous)!;
      const distance = Math.hypot(x - gate.x, z - gate.z);
      expect(distance).toBeGreaterThan(PORTAL_RADIUS);
      expect(distance).toBeLessThan(6);
      expect(groundAt(REGIONS[id], gate.x, gate.z, gate.y ?? 0).height).toBeCloseTo(gate.y ?? 0);
      expect(groundAt(REGIONS[id], x, z, y).height).toBeCloseTo(y);
    }
  });

  it("lifts a low arrival onto the bank instead of ejecting it past the village bounds", () => {
    const x = 4, z = -14.5;
    expect(bankHeight(x, z)).toBeGreaterThan(villageTerrain.stepUp);
    expect(terrainDepenetrate(villageTerrain, x, z, 0)).toEqual({ x, z });
    expect(groundAt(REGIONS.yeoul, x, z, 0).height).toBeCloseTo(bankHeight(x, z));
  });

  it("supports a continuous walk from the return portal to the meadow and back", () => {
    const path = Array.from({ length: 396 }, (_, i) => {
      const z = 21.5 - i * 0.1;
      return { x: Math.max(0, (-z * 4) / 18), z };
    });
    let y = 2;
    for (const { x, z } of [...path, ...path.reverse()]) {
      expect(terrainBlocked(villageTerrain, x, z, y)).toBe(false);
      const hit = groundAt(REGIONS.yeoul, x, z, y);
      expect(hit.midi).toBeNull();
      expect(Math.abs(y - hit.height)).toBeLessThan(0.11);
      y = hit.height;
      if (z === 9) expect(y).toBeCloseTo(bridgeTop(9));
      if (z === -18) expect(y).toBeCloseTo(1.5);
    }
  });

  it("plants each tree on solid ground above the waterline", () => {
    for (const [x, z] of villageTrees) {
      expect(Math.abs(z - creekZ(x))).toBeGreaterThan(2.54);
      expect(bankHeight(x, z)).toBeGreaterThanOrEqual(0);
    }
  });

  it("keeps a player out of the creek, walls and shop counters", () => {
    for (const x of [-19, -13, -7, -3, 3, 7, 13, 19]) {
      expect(terrainBlocked(villageTerrain, x, creekZ(x), 0)).toBe(true);
    }
    for (const [x, z] of [
      [-12, -3],
      [10, -4],
      [-8, 5.15],
      [-10, 0.8],
      [9, 0],
      [1.22, -18],
    ]) {
      expect(terrainBlocked(villageTerrain, x, z, bankHeight(x, z))).toBe(true);
    }
  });
});
