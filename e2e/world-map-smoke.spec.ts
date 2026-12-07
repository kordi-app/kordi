import { expect, test } from "@playwright/test";
import { REGION_IDS } from "../src/widgets/piano-world/engine/regions";
import { collectErrors, openWorld, seedGuest, where } from "./world";

for (const region of REGION_IDS) {
  test(`${region} renders and reports a finite arrival position`, async ({ page }) => {
    await seedGuest(page, {
      bests: { clouds: 12000, night: 16000 },
      caveFound: true,
      dreamFound: true,
      musicBoxFound: true,
    });
    const errors = collectErrors(page);
    const waypoint = ["neon", "cathedral", "lounge"].includes(region) ? `music-${region}.glb` : "world-waypoints.glb";
    const model = page.waitForResponse((response) => response.url().endsWith(`/world/models/${waypoint}`), { timeout: 120000 });
    await openWorld(page, region);
    expect((await model).ok()).toBe(true);
    const position = await where(page);
    expect([position.x, position.y, position.z].every(Number.isFinite)).toBe(true);
    expect(errors).toEqual([]);
  });
}
