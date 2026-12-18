import { describe, expect, it } from "vitest";
import { meadowTerrain, fieldHeight } from "./meadow";
import { createHunt, roamRadius, stepHunt } from "./meadow-hunt";
import { bales, lambHomes, pastureEntry, pastureGate, pastureHeight, pastureTerrain, pastureTrails, rails } from "./pasture";
import { arrivalPoint, PORTAL_RADIUS, REGIONS } from "./regions";
import { terrainBlocked, terrainCameraBlocked, terrainGround } from "./terrain";

describe("the path from Windflower Meadow to Sunset Bell Pasture", () => {
  it("lands clear of each gate and lets the player walk straight back through", () => {
    for (const field of ["pasture", "meadow"] as const) {
      const other = field === "pasture" ? "meadow" : "pasture";
      const terrain = field === "pasture" ? pastureTerrain : meadowTerrain;
      const height = field === "pasture" ? pastureHeight : fieldHeight;
      const gate = REGIONS[field].portals.find(p => p.to === other)!;
      const start = arrivalPoint(field, other);
      expect(start.x).toBe(gate.x);
      expect(start.y).toBeCloseTo(height(start.x, start.z));
      expect(Math.abs(gate.z - start.z)).toBeGreaterThan(PORTAL_RADIUS + 2);
      expect(gate.y).toBeCloseTo(height(gate.x, gate.z));
      for (let i = 0; i <= 60; i++) {
        const z = start.z + (gate.z - start.z) * i / 60;
        expect(terrainBlocked(terrain, gate.x, z, height(gate.x, z))).toBe(false);
      }
    }
    expect(arrivalPoint("pasture", null)).toEqual(pastureEntry);
  });

  it("keeps all trail centres walkable and blocks the posts, hay and fences", () => {
    for (const trail of pastureTrails) {
      for (let i = 1; i < trail.length; i++) {
        const [x0, z0] = trail[i - 1];
        for (let j = 0; j <= 80; j++) {
          const x = x0 + (trail[i][0] - x0) * j / 80;
          const z = z0 + (trail[i][1] - z0) * j / 80;
          const y = pastureHeight(x, z);
          expect(terrainBlocked(pastureTerrain, x, z, y), `trail at ${x},${z}`).toBe(false);
          expect(terrainGround(pastureTerrain, x, z, y).height).toBeCloseTo(y);
        }
      }
    }
    const posts = [-2.8, 2.8].map(x => ({ x, z: pastureGate.z }));
    for (const { x, z } of [...posts, ...rails, ...bales.map(([x, z]) => ({ x, z }))]) {
      expect(terrainBlocked(pastureTerrain, x, z, pastureHeight(x, z))).toBe(true);
    }
  });

  it("leaves no invisible walls at the former barn and roadside trees", () => {
    for (const [x, z] of [[14, -17.8], [13.5, 18.6], [-18, 19], [21, -8.3]]) {
      const y = pastureHeight(x, z);
      expect(terrainBlocked(pastureTerrain, x, z, y)).toBe(false);
      expect(terrainGround(pastureTerrain, x, z, y + 10).height).toBeCloseTo(y);
    }
  });

  it("leaves the entire former tower site open to walking and camera movement", () => {
    for (let x = -10.4; x <= -6.4; x += .25) {
      for (let z = -5.4; z <= -1.4; z += .25) {
        const y = pastureHeight(x, z);
        expect(terrainBlocked(pastureTerrain, x, z, y)).toBe(false);
        expect(terrainGround(pastureTerrain, x, z, y + 12).height).toBeCloseTo(y);
        expect(terrainCameraBlocked(pastureTerrain, x, y + 2, z, .25)).toBe(false);
      }
    }
  });

  it("stops a committed charge at a hay bale even when the player moves away", () => {
    const h = createHunt({ field: "pasture" });
    const [x, z] = bales[2];
    const lamb = h.monsters[0];
    Object.assign(lamb, { x, z: z - 3, hp: 42, dead: 0, yaw: 0, rush: { age: .8, remaining: 6 } });
    for (let i = 0; i < 16; i++) stepHunt(h, .05, pastureEntry, 0, false);
    expect(lamb.rush).toBeNull();
    expect(lamb.z).toBeGreaterThan(z - 3);
    expect(lamb.z).toBeLessThan(z - 1);
    expect(terrainBlocked(pastureTerrain, x, lamb.z, pastureHeight(x, lamb.z))).toBe(false);
  });

  it("keeps the six lambs in their own field and out of the entrance", () => {
    const meadow = createHunt();
    expect(meadow.monsters.map(m => m.species)).toEqual(Array(6).fill("slime"));
    const h = createHunt({ field: "pasture" });
    expect(h.heightAt).toBe(pastureHeight);
    expect(h.monsters.map(m => m.species)).toEqual(Array(6).fill("bell-lamb"));
    expect(h.monsters.map(m => m.home)).toEqual(lambHomes);
    for (let i = 0; i < 600; i++) {
      stepHunt(h, .05, pastureEntry, 0, false);
      for (const { x, z, home } of h.monsters) {
        expect(Math.hypot(x - home.x, z - home.z)).toBeLessThanOrEqual(roamRadius);
        expect(Math.hypot(x - pastureEntry.x, z - pastureEntry.z)).toBeGreaterThan(7);
        expect(terrainBlocked(pastureTerrain, x, z, pastureHeight(x, z))).toBe(false);
      }
    }
  });
});
