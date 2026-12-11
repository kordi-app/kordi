import { expect, it } from "vitest";
import { BUSHES, ISLAND_TERRAIN, NATURE_SOLIDS, ROCKS, TREES } from "./nature";
import { terrainBlocked } from "./terrain";

it("treats low bushes as scenery while tree trunks and large rocks remain solid", () => {
  const colliderPositions = new Set(NATURE_SOLIDS.map(({ foot }) => `${foot.x},${foot.z}`));
  expect(BUSHES.length).toBeGreaterThan(0);
  expect(BUSHES.some(({ x, z }) => colliderPositions.has(`${x},${z}`))).toBe(false);
  expect(TREES.every(({ x, z }) => terrainBlocked(ISLAND_TERRAIN, x, z, 0))).toBe(true);
  for (const { x, z } of ROCKS.filter(({ scale }) => scale > 0.45)) {
    expect(terrainBlocked(ISLAND_TERRAIN, x, z, 0)).toBe(true);
  }
});
