import { expect, test, type Page } from "@playwright/test";
import { KEEP, freight } from "../src/widgets/piano-world/engine/citadel";
import { openWorld, teleport, where } from "../e2e/world";

const keep = (p: Page) => p.evaluate(() => window.__kordi!.citadel);

test("shared shortcuts, freight calls, an independent jump and late join", async ({ page, browser }) => {
  const peer = await browser.newPage();
  try {
    await Promise.all([openWorld(page, "citadel"), openWorld(peer, "citadel")]);
    for (const p of [page, peer]) await expect.poll(async () => (await keep(p))?.shared).toBe(true);
    for (const [key, pad] of Object.entries(KEEP.switches)) {
      await teleport(page, pad);
      await expect.poll(async () => (await keep(peer))?.ways).toContain(key);
      await teleport(page, { ...KEEP.entry, x: -5 });
      await expect.poll(async () => (await where(page)).z).toBeCloseTo(51);
    }
    await teleport(page, { x: freight.x, y: 52, z: freight.z });
    await peer.waitForFunction(() => window.__kordi!.lift!.y < 50);
    const trip = await peer.evaluate(() => window.__kordi!.lift!.startedAt);
    await page.keyboard.press("Space");
    await page.waitForFunction(() => window.__kordi!.airborne);
    await teleport(peer, { x: freight.x, y: 52, z: freight.upperPadZ });
    await page.waitForFunction(() => window.__kordi!.lift!.nextAt > 0);
    expect(await page.evaluate(() => window.__kordi!.lift!.startedAt)).toBe(trip);
    await peer.waitForFunction(() => window.__kordi!.lift!.y === 12);
    await openWorld(page, "citadel");
    await expect.poll(async () => (await keep(page))?.ways.length).toBe(7);
    await expect.poll(async () => page.evaluate(() => window.__kordi!.lift!.y)).toBe(52);
  } finally {
    await peer.close();
  }
});
