import { expect, test } from "@playwright/test";
import { CAVE_PORTAL, CLIFF } from "../src/widgets/piano-world/engine/island";
import { BUSHES, ISLAND_TERRAIN } from "../src/widgets/piano-world/engine/nature";
import { REGIONS } from "../src/widgets/piano-world/engine/regions";
import { terrainBlocked } from "../src/widgets/piano-world/engine/terrain";
import { collectErrors, jumpUntilUp, openWorld, teleport, waitForRegion, where } from "./world";

test("Kordi stays visible while walking behind the harp waterfall", async ({ page }) => {
  const errors = collectErrors(page);
  let treeRequests = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/world/models/hall-trees.glb")) treeRequests++;
  });
  await openWorld(page, "hall");
  const start = { x: CAVE_PORTAL.x, y: 0, z: CLIFF.front + 5 };
  const range = () => page.evaluate(() => window.__kordi!.walkView?.range);
  await teleport(page, start);
  await expect.poll(async () => (await where(page)).z).toBeCloseTo(start.z);
  await expect.poll(range).toBeCloseTo(REGIONS.hall.camera[2]);
  await page.keyboard.down("ArrowUp");
  try {
    await page.waitForFunction(z => window.__kordi!.pos.z < z, CAVE_PORTAL.z + 4);
  } finally {
    await page.keyboard.up("ArrowUp");
  }
  expect((await where(page)).region).toBe("hall");
  await expect.poll(range).toBeCloseTo(7);
  await jumpUntilUp(page);
  expect(await range()).toBeCloseTo(7);
  await page.waitForFunction(() => !window.__kordi!.airborne);
  await expect.poll(() => page.evaluate(() => window.__kordi?.markerVisible)).toBe(false);
  await page.keyboard.down("ArrowUp");
  try {
    await waitForRegion(page, "clouds");
  } finally {
    await page.keyboard.up("ArrowUp");
  }
  const home = REGIONS.clouds.portals.find(portal => portal.to === "hall")!;
  await teleport(page, { x: home.x + 1.6, y: 0, z: home.z });
  await expect.poll(async () => (await where(page)).x).toBeCloseTo(home.x + 1.6);
  await page.keyboard.down("ArrowLeft");
  try {
    await waitForRegion(page, "hall");
  } finally {
    await page.keyboard.up("ArrowLeft");
  }
  expect((await where(page)).z).toBeLessThan(CLIFF.front);
  await expect.poll(() => page.evaluate(() => window.__kordi?.markerVisible)).toBe(false);
  await expect.poll(range).toBeCloseTo(7);
  // Returning through the portal reuses the parsed trees from the first visit.
  expect(treeRequests).toBe(1);
  expect(errors).toEqual([]);
});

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
