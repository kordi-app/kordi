import { test, expect, type Page } from "@playwright/test";
import { collectErrors, openWorld, teleport, waitForRegion, where } from "./world";

async function walk(page: Page, axis: "x" | "z", target: number) {
  const sign = Math.sign(target - (await where(page))[axis]);
  const key = axis === "x" ? (sign > 0 ? "ArrowRight" : "ArrowLeft") : sign > 0 ? "ArrowDown" : "ArrowUp";
  await page.keyboard.down(key);
  try {
    await page.waitForFunction(
      ({ axis, sign, target }) => sign * (target - window.__kordi!.pos[axis]) < 0.32,
      { axis, sign, target },
      { timeout: 22000 },
    );
  } catch (error) {
    throw new Error(JSON.stringify({ axis, target, position: await where(page) }), { cause: error });
  } finally {
    await page.keyboard.up(key);
  }
}

test("walk through the bell tower, reach the rampart on foot, and return through the entrance", async ({ page }) => {
  const errors = collectErrors(page);
  await openWorld(page, "hall");
  await teleport(page, { x: 0, z: -37, y: 0 });
  await expect.poll(async () => (await where(page)).z).toBeCloseTo(-37);
  await page.keyboard.down("ArrowUp");
  await waitForRegion(page, "citadel");
  await page.keyboard.up("ArrowUp");
  const route: [number, number, number][] = [
    [-40, 51, 12],
    [-40, 14, 22],
    [-40, -17, 32],
    [-46, -17, 32],
    [-46, -24, 32],
    [0, -24, 45],
    [0, -47, 52],
    [50, -47, 60],
  ];
  for (const [x, z, y] of route) {
    const pos = await where(page);
    if (Math.abs(pos.x - x) > 0.65) await walk(page, "x", x);
    if (Math.abs(pos.z - z) > 0.65) await walk(page, "z", z);
    await expect.poll(async () => (await where(page)).y, { timeout: 3000 }).toBeCloseTo(y, 1);
  }
  await teleport(page, { x: 0, y: 12, z: 51 });
  await expect.poll(async () => (await where(page)).y).toBeCloseTo(12);
  await page.keyboard.down("ArrowDown");
  await waitForRegion(page, "hall");
  await page.keyboard.up("ArrowDown");
  expect((await where(page)).z).toBeGreaterThan(-41);
  expect(errors).toEqual([]);
});

test("the canal leads up through the prison to the main gate", async ({ page }) => {
  await openWorld(page, "citadel");
  await walk(page, "x", 12);
  await walk(page, "z", 13);
  await expect.poll(async () => (await where(page)).y).toBeCloseTo(0);
  await walk(page, "x", -18);
  await walk(page, "z", -6);
  await expect.poll(async () => (await where(page)).y).toBeCloseTo(6);
  await walk(page, "x", 11);
  await expect.poll(async () => (await where(page)).y).toBeCloseTo(12);
  await walk(page, "z", 20);
  await walk(page, "x", 0);
  await walk(page, "z", 40);
});

test("cross the ship into the cathedral, then descend the awnings", async ({ page }) => {
  await openWorld(page, "citadel");
  await teleport(page, { x: -39, y: 32, z: -15 });
  await expect.poll(async () => (await where(page)).y).toBeCloseTo(32);
  await walk(page, "x", 48);
  await walk(page, "z", -4.5);
  await expect.poll(async () => (await where(page)).y).toBeCloseTo(27);
  await walk(page, "z", 6);
  await expect.poll(async () => (await where(page)).y).toBeCloseTo(22);
});

test("the front gate is open on arrival without collecting or operating anything", async ({ page }) => {
  await openWorld(page, "citadel");
  await walk(page, "z", 24);
  await expect.poll(async () => (await where(page)).y).toBeCloseTo(12);
  await expect(page.getByText(/◆|호박석|발판을 밟아|안쪽에서 열려요/)).toHaveCount(0);
  expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k.includes("world.citadel-")))).toEqual([]);
});
