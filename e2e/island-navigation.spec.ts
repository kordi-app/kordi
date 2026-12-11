import { expect, test } from "@playwright/test";
import { BUSHES, ISLAND_TERRAIN } from "../src/widgets/piano-world/engine/nature";
import { REGIONS } from "../src/widgets/piano-world/engine/regions";
import { terrainBlocked } from "../src/widgets/piano-world/engine/terrain";
import { collectErrors, openWorld, teleport, waitForRegion, where } from "./world";

test("Kordi can walk through a low bush and enter a hall portal on foot", async ({ page }) => {
  const errors = collectErrors(page);
  await openWorld(page, "hall");
  const bush = BUSHES.find(({ x, z }) => x > -34 && x < -7 && z > 20 && z < 31
    && [-1.5, -1, -0.5, 0, 0.5, 1, 1.5].every(dx => !terrainBlocked(ISLAND_TERRAIN, x + dx, z, 0)));
  if (!bush) throw new Error("No low bush with a clear walking route near the plaza");
  await teleport(page, { x: bush.x - 1.5, y: 0, z: bush.z });
  await expect.poll(async () => (await where(page)).x).toBeCloseTo(bush.x - 1.5);
  await page.keyboard.down("ArrowRight");
  try {
    await expect.poll(async () => (await where(page)).x).toBeGreaterThan(bush.x + 1);
  } finally {
    await page.keyboard.up("ArrowRight");
  }
  expect((await where(page)).z).toBeCloseTo(bush.z, 0);

  const portal = REGIONS.hall.portals.find(({ to }) => to === "neon")!;
  await teleport(page, { x: portal.x, y: 0, z: portal.z + 3 });
  await expect.poll(async () => (await where(page)).z).toBeCloseTo(portal.z + 3);
  await page.keyboard.down("ArrowUp");
  try {
    await waitForRegion(page, "neon");
  } finally {
    await page.keyboard.up("ArrowUp");
  }
  expect(errors).toEqual([]);
});
