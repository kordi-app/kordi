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

test("the meadow gate pauses a guest until they dismiss it, then rearms on leaving", async ({ page }) => {
  const errors = collectErrors(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openWorld(page, "yeoul");
  await teleport(page, { x: 4, y: 1.2, z: -14.5 });
  await expect.poll(async () => (await where(page)).z).toBeCloseTo(-14.5);
  const dialog = page.getByRole("dialog", { name: "로그인이 필요합니다" });
  await page.keyboard.down("ArrowUp");
  await expect(dialog).toBeVisible();
  await page.keyboard.up("ArrowUp");
  const atGate = await where(page);
  expect(atGate.region).toBe("yeoul");
  await expect(dialog.getByRole("button", { name: "Google로 로그인" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  expect((await where(page)).z).toBeCloseTo(atGate.z);
  await page.keyboard.down("ArrowDown");
  await page.waitForFunction(() => window.__kordi!.pos.z > -15.5);
  await page.keyboard.up("ArrowDown");
  await page.keyboard.down("ArrowUp");
  await expect(dialog).toBeVisible();
  await page.keyboard.up("ArrowUp");
  await dialog.getByRole("button", { name: "돌아가기" }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/region=yeoul/);
  expect((await where(page)).region).toBe("yeoul");
  expect(errors).toEqual([]);
});
