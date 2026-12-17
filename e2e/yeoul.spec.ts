import { test, expect } from "@playwright/test";
import { collectErrors, openWorld, teleport, waitForRegion, where } from "./world";

test("a guest can visit Yeoul via the forest, cross the mill bridge and walk home", async ({ page }) => {
  const errors = collectErrors(page);
  await openWorld(page, "hall");
  await teleport(page, { x: 76, z: -32.5, y: 0 });
  await expect.poll(async () => (await where(page)).x).toBeCloseTo(76);
  await page.keyboard.down("ArrowRight");
  await waitForRegion(page, "yeoul");
  await page.keyboard.up("ArrowRight");
  const arrival = await where(page);
  expect(arrival.y).toBeCloseTo(2);
  expect(arrival.z).toBeCloseTo(18);

  await page.keyboard.down("ArrowUp");
  await page.waitForFunction(() => window.__kordi!.pos.z < 9.6);
  const bridge = await where(page);
  expect(bridge.y).toBeGreaterThan(0.36);
  await page.waitForFunction(() => window.__kordi!.pos.z < 1);
  await page.keyboard.up("ArrowUp");
  expect((await where(page)).y).toBeCloseTo(0);
  await page.keyboard.down("ArrowDown");
  await waitForRegion(page, "hall");
  await page.keyboard.up("ArrowDown");
  expect((await where(page)).x).toBeCloseTo(80);
  await expect.poll(async () => (await where(page)).region).toBe("hall");
  expect(errors).toEqual([]);
});
