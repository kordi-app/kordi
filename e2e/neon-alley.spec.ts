import { expect, test } from "@playwright/test";
import { openWorld, teleport, where } from "./world";

test("one sidewalk note opens a walkable route to the hidden record shop roof", async ({ page }) => {
  const furniture = page.waitForResponse((response) => response.url().endsWith("/world/models/neon-rooftop.glb"));
  await openWorld(page, "neon");
  expect((await furniture).ok()).toBe(true);

  await teleport(page, { x: 12.66, y: 0, z: -10.7 });
  await expect.poll(() => page.evaluate(() =>
    window.__kordi!.voices.some((voice) => voice.id === "xylophone" && voice.midi === 70),
  )).toBe(true);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await teleport(page, { x: 8.45, y: 0, z: -11.35 });
  await expect.poll(async () => (await where(page)).x).toBeCloseTo(8.45);
  await page.keyboard.down("ArrowUp");
  try {
    await expect.poll(async () => (await where(page)).y, { timeout: 25_000 }).toBeGreaterThanOrEqual(2.22);
    await expect.poll(() => page.evaluate(() =>
      window.__kordi!.voices.some((voice) => voice.id === "harp" && voice.midi === 77),
    ), { timeout: 10_000 }).toBe(true);
  } finally {
    await page.keyboard.up("ArrowUp");
  }
  expect((await where(page)).z).toBeLessThan(-17);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
