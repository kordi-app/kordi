import { expect, test, type Page } from "@playwright/test";
import { GATE, GROTTO, SCORE } from "../src/widgets/piano-world/engine/summit";
import { SPRING } from "../src/widgets/piano-world/engine/summit-water";
import { LOOKOUT, SUMMIT } from "../src/widgets/piano-world/engine/falls-trail";
import { collectErrors, openWorld, teleport, where } from "./world";

async function walk(page: Page, axis: "x" | "z", target: number) {
  const sign = Math.sign(target - (await where(page))[axis]);
  const key = axis === "x" ? (sign > 0 ? "ArrowRight" : "ArrowLeft") : sign > 0 ? "ArrowDown" : "ArrowUp";
  await page.keyboard.down(key);
  try {
    await page.waitForFunction(
      ({ axis, target, sign }) => sign * (target - window.__kordi!.pos[axis]) < 0.33,
      { axis, target, sign },
      { timeout: 25000 },
    );
  } finally {
    await page.keyboard.up(key);
  }
}

test("find the score, play the summit piano and descend to the pipe forest", async ({ page }) => {
  const errors = collectErrors(page);
  await openWorld(page, "hall");
  await teleport(page, { x: LOOKOUT.x, y: LOOKOUT.top, z: LOOKOUT.z });
  await expect.poll(() => page.evaluate(() => localStorage.getItem("kordi:v1:world.falls-score"))).toBe("true");
  await teleport(page, { x: -70, y: SUMMIT, z: -46.25 });
  await expect.poll(async () => (await where(page)).x).toBeCloseTo(-70);
  await walk(page, "x", -80);
  await expect(page.getByRole("button", { name: "폭포 정상에서 낚시" })).toBeVisible();
  await walk(page, "x", GATE.x);
  await walk(page, "z", -45.4);
  await expect.poll(async () => (await where(page)).y).toBeCloseTo(SUMMIT + 0.13, 1);
  await page.evaluate(() => (window.__kordi!.steps.length = 0));
  await walk(page, "x", GATE.x + 2);
  await walk(page, "x", GATE.x);
  await expect.poll(() => page.evaluate(() => window.__kordi!.steps.map((s) => s.midi))).toEqual(SCORE.slice(1));
  await expect.poll(() => page.evaluate(() => localStorage.getItem("kordi:v1:world.falls-passage"))).toBe("true");
  await walk(page, "z", GROTTO.z);
  await expect.poll(async () => (await where(page)).y).toBeCloseTo(GROTTO.top, 1);
  await walk(page, "x", GROTTO.x);
  await expect.poll(() => page.evaluate(() => window.__kordi!.voices.some((v) => v.id === "harp" && v.midi === 76))).toBe(true);
  await walk(page, "x", -73.5);
  await walk(page, "z", -20);
  await expect.poll(async () => (await where(page)).y).toBeCloseTo(0, 1);
  expect((await where(page)).region).toBe("hall");
  expect(errors).toEqual([]);
});

test("summit freshwater aim faces the pond and casts even when arriving from the west", async ({ page }) => {
  const errors = collectErrors(page);
  await openWorld(page, "hall");
  await teleport(page, { x: SPRING.x, y: SUMMIT, z: -46.25 });
  await page.getByRole("button", { name: "폭포 정상에서 낚시" }).click();
  const dialog = page.getByRole("dialog", { name: "폭포 정상 호수" });
  await expect(dialog.getByRole("button", { name: "낚싯줄 던지기" })).toBeEnabled();
  const view = () => page.evaluate(() => window.__kordi?.fishingView);
  await expect.poll(async () => (await view())?.landing).toEqual({ x: SPRING.x, z: SPRING.z });
  await expect.poll(async () => (await view())?.cameraZ).toBeGreaterThan(-41);
  await page.keyboard.press("r");
  await expect.poll(async () => (await view())?.target).toEqual({ x: SPRING.x, z: SPRING.z });
  expect(errors).toEqual([]);
});
