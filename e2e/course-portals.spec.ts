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

test("guest visits keep their ID across a portal and get a new ID on refresh", async ({ page }) => {
  const visits: { region: string | null; id: string }[] = [];
  await page.routeWebSocket(/\/ws\/world\?/, (socket) => {
    const region = new URL(socket.url()).searchParams.get("region");
    socket.onMessage((frame) => {
      const message = JSON.parse(frame.toString());
      if (message.t === "guestVisit") visits.push({ region, id: message.visitId });
    });
    socket.send(JSON.stringify({ t: "welcome", region, id: "guest", players: [], online: 1, ch: 1, guestVisits: true }));
  });
  await openWorld(page, "clouds");
  await expect.poll(() => visits.at(-1)?.region).toBe("clouds");
  const firstId = visits.at(-1)!.id;
  expect(firstId).toMatch(/^[0-9a-f-]{36}$/i);
  const gate = goalSpots(COURSES.clouds).portal;
  await teleport(page, { x: gate.x, y: gate.y, z: gate.z + 1.5 });
  await walkThrough(page, "ArrowUp", "night");
  await expect.poll(() => visits.at(-1)).toEqual({ region: "night", id: firstId });
  await page.reload();
  await expect.poll(() => visits.at(-1)?.id).not.toBe(firstId);
});

test("taking a course portal and refreshing preserves the destination and landing", async ({ page }) => {
  await openWorld(page, "clouds");

  for (const [earlier, later] of [["clouds", "night"], ["night", "ruins"], ["ruins","lagoon"], ["lagoon","clockwork"], ["clockwork","symphony"]] as const) {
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
    expect(await page.evaluate(id => localStorage.getItem("kordi:v1:world.cleared."+id), earlier)).toBeNull();
    await walkThrough(page, "ArrowUp", later);
  }
});
