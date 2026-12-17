import { expect, test } from "@playwright/test";
import { REGION_IDS } from "../src/widgets/piano-world/engine/regions";
import { collectErrors, openWorld, seedGuest, where } from "./world";

for (const region of REGION_IDS) {
  test(`${region} renders and reports a finite arrival position`, async ({ page }) => {
    await seedGuest(page, {
      bests: { clouds: 12000, night: 16000, ruins: 19000, lagoon: 22000, clockwork: 25000 },
      caveFound: true,
      dreamFound: true,
      musicBoxFound: true,
    });
    const errors = collectErrors(page);
    // The Keep builds its geometry in the scene. Other regions load their own landmark models.
    const landmark = {
      hall: "hall-trees.glb",
      yeoul: "yeoul.glb",
      neon: "music-neon.glb",
      cathedral: "music-cathedral.glb",
      lounge: "music-lounge.glb",
      salon: "neon-salon.glb",
    } as Partial<Record<typeof region, string>>;
    const asset = landmark[region] ?? "world-waypoints.glb";
    const [ready] = await Promise.all([
      region === "citadel"
        ? page.waitForFunction(() => (window.__kordi?.keepView?.distance ?? 0) > 0)
        : page.waitForResponse((response) => response.url().endsWith(`/world/models/${asset}`), { timeout: 120000 }),
      openWorld(page, region),
    ]);
    if ("ok" in ready) expect(ready.ok()).toBe(true);
    const position = await where(page);
    expect([position.x, position.y, position.z].every(Number.isFinite)).toBe(true);
    expect(errors).toEqual([]);
  });
}
