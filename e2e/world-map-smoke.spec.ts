import { expect, test } from "@playwright/test";
import { isHuntingField } from "../src/widgets/piano-world/engine/hunting-field";
import { REGION_IDS } from "../src/widgets/piano-world/engine/regions";
import { collectErrors, openWorld, seedGuest, waitForRegion, where } from "./world";

for (const region of REGION_IDS) {
  // The member entry with the actual model and authenticated channel runs in qa/world-member.spec.ts.
  if (isHuntingField(region)) {
    test(`a guest ${region} link stops at the village gate before loading the field`, async ({ page }) => {
      const errors = collectErrors(page);
      const assets: string[] = [];
      page.on("request", r => { if (/\/world\/models\/(meadow|pasture|bell-lamb)\.glb/.test(r.url())) assets.push(r.url()); });
      await page.goto(`/ko?region=${region}&quality=minimal`);
      await waitForRegion(page, "yeoul");
      await expect(page).toHaveURL(/region=yeoul/);
      await expect(page.getByRole("dialog", { name: "로그인이 필요합니다" })).toBeVisible();
      expect((await where(page)).z).toBeCloseTo(-14.5);
      expect(assets).toEqual([]);
      expect(errors).toEqual([]);
    });
    continue;
  }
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
