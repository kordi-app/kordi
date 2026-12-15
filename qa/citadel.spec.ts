import { expect, test, type Page } from "@playwright/test";
import { freight } from "../src/widgets/piano-world/engine/citadel";
import { openWorld, teleport, where } from "../e2e/world";

const lift = (page: Page) => page.evaluate(() => window.__kordi!.lift);

test("automatic freight is shared without a call, even after jumping off or joining late", async ({ page, browser }) => {
  const peer = await browser.newPage();
  try {
    await Promise.all([openWorld(page, "citadel"), openWorld(peer, "citadel")]);
    for (const p of [page, peer]) await expect.poll(async () => (await lift(p))?.shared).toBe(true);
    await teleport(page, { x: freight.x, y: freight.low, z: freight.z });
    await page.waitForFunction((low) => window.__kordi!.lift!.y === low, freight.low);
    await page.waitForFunction((low) => window.__kordi!.pos.y > low + 1, freight.low);
    const trip = (await lift(page))!.startedAt;
    await expect.poll(async () => (await lift(peer))?.startedAt).toBe(trip);
    await page.keyboard.press("Space");
    await page.waitForFunction(() => window.__kordi!.airborne);
    expect((await where(page)).y).toBeGreaterThan(freight.low);
    expect((await lift(peer))!.startedAt).toBe(trip);
    await openWorld(page, "citadel");
    await expect.poll(async () => (await lift(page))?.shared).toBe(true);
    await expect.poll(async () => {
      const [a, b] = await Promise.all([lift(page), lift(peer)]);
      return a && b && a.startedAt === b.startedAt && Math.abs(a.y - b.y) < 1;
    }).toBe(true);
  } finally {
    await peer.close();
  }
});
