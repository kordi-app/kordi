import { expect, test } from "@playwright/test";
import { CHIMES, CROSSING_Z, FLIGHTS, LIFT, SUMMIT, TRAIL_START } from "../src/widgets/piano-world/engine/falls-trail";
import { collectErrors, openWorld, teleport, where } from "./world";

test("walk up the falls, play eight chimes and reopen the shortcut from below", async ({ page }) => {
  const errors = collectErrors(page);
  await openWorld(page, "hall");
  await teleport(page, { x: TRAIL_START.x, z: TRAIL_START.z + 1, y: 0 });
  await expect.poll(async () => (await where(page)).x).toBeCloseTo(TRAIL_START.x);

  async function go(axis: "x" | "z", target: number) {
    const sign = Math.sign(target - (await where(page))[axis]);
    const key = axis === "x" ? (sign > 0 ? "ArrowRight" : "ArrowLeft") : sign > 0 ? "ArrowDown" : "ArrowUp";
    await page.keyboard.down(key);
    try {
      await page.waitForFunction(
        ({ axis, sign, target }) => sign * (target - window.__kordi!.pos[axis]) < 0.32,
        { axis, sign, target },
        { timeout: 25_000 },
      );
    } finally {
      await page.keyboard.up(key);
    }
  }

  for (const { dx, landing } of FLIGHTS) {
    await go(dx ? "x" : "z", dx ? landing.x : landing.z);
    await expect.poll(async () => (await where(page)).y).toBeCloseTo(landing.top, 1);
  }
  await go("z", CROSSING_Z);
  await go("x", -66.55);
  const sounds = await page.evaluate(() => window.__kordi!.voices.filter((v) => v.id === "crystal").map((v) => v.midi));
  expect(sounds).toEqual(CHIMES.map((key) => key.midi));
  await go("z", -46.25);
  await go("x", LIFT.x);
  await go("z", LIFT.z);
  await expect.poll(async () => (await where(page)).y).toBeCloseTo(LIFT.low);
  expect(await page.evaluate(() => localStorage.getItem("kordi:v1:world.harp-lift"))).toBe("true");

  await openWorld(page, "hall");
  await teleport(page, { x: LIFT.x, y: 0, z: LIFT.z + 4 });
  await expect.poll(async () => (await where(page)).x).toBeCloseTo(LIFT.x);
  await go("z", LIFT.z);
  await expect.poll(async () => (await where(page)).y).toBeCloseTo(SUMMIT);
  await go("z", -46.25);
  expect((await where(page)).region).toBe("hall");
  expect(errors).toEqual([]);
});

test("falls behind the crossing and into the shallow pond keep the player visible", async ({ page }) => {
  const errors = collectErrors(page);
  await openWorld(page, "hall");
  for (const [x, z, floor] of [[-62, -55, 12.48], [-59, -54.8, 13.99], [-76, -50, 14.78]]) {
    await teleport(page, { x, z, y: 17 });
    await expect.poll(async () => (await where(page)).y).toBeCloseTo(floor);
    await page.waitForTimeout(1200); // let the camera settle and the GPU occlusion query finish
    await expect.poll(() => page.evaluate(() => window.__kordi!.markerVisible)).toBe(false);
  }
  expect(errors).toEqual([]);
});
