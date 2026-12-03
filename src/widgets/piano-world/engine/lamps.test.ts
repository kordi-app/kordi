import { describe, expect, it } from "vitest";
import { LAMPS } from "./island";
import { ISLAND_TERRAIN } from "./nature";
import { terrainBlocked, terrainCeiling, terrainDepenetrate, terrainGround } from "./terrain";

describe("hall path lamps", () => {
  it("stops Kordi at each post, including after a warp inside one", () => {
    for (const { x, z } of LAMPS) {
      expect(terrainBlocked(ISLAND_TERRAIN, x + 0.85, z, 0)).toBe(true);
      const clear = terrainDepenetrate(ISLAND_TERRAIN, x, z, 0);
      expect(Math.hypot(clear.x - x, clear.z - z)).toBeGreaterThan(0.88);
      expect(terrainBlocked(ISLAND_TERRAIN, clear.x, clear.z, 0)).toBe(false);
    }
  });

  it("leaves walking room beside the shaft and collides with the lantern at jump height", () => {
    const { x, z } = LAMPS[0];
    expect(terrainBlocked(ISLAND_TERRAIN, x + 0.94, z, 0)).toBe(false);
    expect(terrainBlocked(ISLAND_TERRAIN, x + 0.94, z, 1)).toBe(true);
    expect(terrainCeiling(ISLAND_TERRAIN, x + 0.94, z, 0, 1)).toBeCloseTo(0.6);
    expect(terrainBlocked(ISLAND_TERRAIN, x + 1.14, z, 1)).toBe(false);
    expect(terrainGround(ISLAND_TERRAIN, x, z, 3.5).height).toBeCloseTo(3.35);
    expect(terrainGround(ISLAND_TERRAIN, x + 0.70, z, 3.5).height).toBeLessThan(3.35);
  });
});
