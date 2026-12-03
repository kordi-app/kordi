import { expect, test, type Page } from "@playwright/test";
import { COURSES, goalSpots } from "../src/widgets/piano-world/engine/course";
import { openWorld, teleport, waitForRegion, where } from "./world";

async function walkThrough(page: Page, key: string, destination: string) {
  await page.waitForFunction(() => !window.__kordi!.teleport);
  await page.keyboard.down(key);
  try {
    await waitForRegion(page, destination);
  } finally {
    await page.keyboard.up(key);
  }
}

test("taking a course portal and refreshing preserves the destination and landing", async ({ page }) => {
  await openWorld(page, "clouds");

  for (const [earlier, later] of [["clouds", "night"], ["night", "ruins"]] as const) {
    const course = COURSES[earlier];
    const gate = goalSpots(course).portal;
    const approach = { x: gate.x, y: gate.y, z: gate.z + 1.5 };
    await teleport(page, approach);
    await walkThrough(page, "ArrowUp", later);
    await page.reload();
    await waitForRegion(page, later);
    expect((await where(page)).y).toBeCloseTo(0);

    const start = COURSES[later].start;
    await teleport(page, { x: start.x - 3.1, y: 0, z: start.z + 0.6 });
    await walkThrough(page, "ArrowLeft", earlier);
    await expect.poll(async () => (await where(page)).y).toBeCloseTo(gate.y);
    await page.reload();
    await waitForRegion(page, earlier);
    const landed = await where(page);
    const summit = course.platforms[course.goalIndex];
    expect(landed.y).toBeCloseTo(summit.y);
    expect(Math.abs(landed.x - summit.x)).toBeLessThan(summit.width / 2);
    expect(Math.abs(landed.z - summit.z)).toBeLessThan(summit.depth / 2);

    // Stepping off the summit and back on must not award a new climb.
    const rest = course.platforms.find((platform) => platform.kind === "rest")!;
    await teleport(page, { x: rest.x, y: rest.y, z: rest.z });
    await expect.poll(async () => (await where(page)).y).toBeCloseTo(rest.y);
    await teleport(page, approach);
    await expect.poll(async () => (await where(page)).y).toBeCloseTo(summit.y);
    const best = await page.evaluate((key) => localStorage.getItem(key), `kordi:v1:world.course-best.${earlier}`);
    expect(best).toBeNull();
    await walkThrough(page, "ArrowUp", later);
  }
});
