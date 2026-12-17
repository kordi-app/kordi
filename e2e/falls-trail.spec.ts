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

test("jumping up the waterfall stairs keeps the camera climbing smoothly", async ({ page }) => {
  const flight = FLIGHTS[0];
  await openWorld(page, "hall");
  await teleport(page, { ...TRAIL_START, y: flight.top });
  await page.waitForFunction((x) => window.__kordi!.pos.x === x, flight.x);
  await page.keyboard.down("ArrowUp");
  try {
    await page.waitForFunction((z) => window.__kordi!.pos.z < z - 0.6, flight.z);
    await page.keyboard.down("Space");
    const climb = await page.evaluate((stop) => new Promise<{ rise: number; biggestStep: number; jumped: boolean }>((resolve) => {
      const start = window.__kordi!.walkView!.height;
      let previous = start, biggestStep = 0, jumped = false;
      function sample() {
        const { pos, airborne, walkView } = window.__kordi!;
        const height = walkView!.height;
        jumped ||= airborne;
        biggestStep = Math.max(biggestStep, Math.abs(height - previous));
        previous = height;
        if (pos.z > stop) requestAnimationFrame(sample);
        else resolve({ rise: height - start, biggestStep, jumped });
      }
      sample();
    }), flight.landing.z + 1);
    expect(climb.jumped).toBe(true);
    expect(climb.rise).toBeGreaterThan(1.5);
    // Walking up a 1:2 slope gains ~0.105 per 50 ms simulation step.
    expect(climb.biggestStep).toBeLessThan(0.2);
  } finally {
    await page.keyboard.up("Space");
    await page.keyboard.up("ArrowUp");
  }
});

test("jumping on the rising falls lift clears the deck and lands back on it", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("kordi:v1:world.harp-lift-trip", JSON.stringify({ startedAt: 1, toTop: false }));
  });
  await openWorld(page, "hall");
  await teleport(page, { x: LIFT.x, y: LIFT.low, z: LIFT.z });
  await page.waitForFunction((low) => window.__kordi!.lift!.y > low + 0.5, LIFT.low);
  await page.keyboard.down("Space");
  try {
    const jump = await page.evaluate(() => new Promise<{ clearance: number; landedAt: number }>((resolve) => {
      let clearance = 0, jumped = false;
      function sample() {
        const { pos, lift, airborne } = window.__kordi!;
        jumped ||= airborne;
        clearance = Math.max(clearance, pos.y - lift!.y);
        if (jumped && !airborne) resolve({ clearance, landedAt: lift!.y });
        else requestAnimationFrame(sample);
      }
      sample();
    }));
    expect(jump.clearance).toBeGreaterThan(1);
    expect(jump.landedAt).toBeGreaterThan(LIFT.low + 1);
  } finally {
    await page.keyboard.up("Space");
  }
  await expect.poll(async () => (await where(page)).y).toBeCloseTo(SUMMIT);
});
