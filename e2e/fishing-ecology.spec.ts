import { expect, test } from "@playwright/test";
import { openWorld, teleport } from "./world";
import { openPier, seedGuestLine } from "./fishing-fixtures";
import { HALL_FRONT_PIER, HALL_PIER } from "../src/widgets/piano-world/engine/hall-pier";
import { hallFishingTargetAt, isFishingWater, streamFishingTargetAt } from "../src/widgets/piano-world/engine/hall-shore";
import { schoolNear, oceanShadowPose } from "../src/widgets/piano-world/fishing-water";
import { FISH_BY_SITE, type FishingSite, type FishingCast, type Fish } from "../src/widgets/piano-world/lib/neon-fishing";
import { planEncounter, SPLASH_MS } from "../src/widgets/piano-world/lib/fishing-encounter";
import { specimen } from "../src/widgets/piano-world/lib/fish-record";
import ko from "../src/shared/config/messages/ko.json";

// Find legal casts on the actual map. Restore each line to exercise the controller,
// renderer and IndexedDB without spending real days waiting for rare spawns.
function playableLines(site: FishingSite) {
  const creek = site === "stream";
  const stand = creek ? { x: 49, z: 0 } : site === "front" ? HALL_FRONT_PIER : HALL_PIER;
  const water = (p: { x: number; z: number }) => isFishingWater(creek, p);
  const lines = new Map<Fish, FishingCast>();
  for (let hour = 0; hour < 16000 && lines.size < FISH_BY_SITE[site].length; hour++) {
    const at = Date.UTC(2026, 11, 8, hour, 10);
    for (const home of schoolNear(site, stand, 10, at, water)) {
      if (lines.has(home.species)) continue;
      const pose = oceanShadowPose(home, at + SPLASH_MS, home.water, { x: 0, z: 0, facing: 0 });
      const target = { x: pose.x + .15 * Math.sin(pose.facing), z: pose.z + .15 * Math.cos(pose.facing) };
      if (!(creek ? streamFishingTargetAt(stand.x, .5, stand.z, target) : hallFishingTargetAt(stand.x, stand.z, target))) continue;
      const plan = planEncounter(site, target, at, "basic", false, {}, 0, false, water, () => .6);
      if (plan.shadow === home.key) lines.set(home.species, { ...plan, id: home.species, started: at, site, target });
    }
  }
  expect([...lines.keys()].sort()).toEqual([...FISH_BY_SITE[site]].sort());
  return lines;
}

for (const site of ["stream", "front", "north"] as const) {
  test(`playable ${site} encounters record each species exactly once`, async ({ page }) => {
    test.setTimeout(300_000);
    const lines = playableLines(site);
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", msg => { if (msg.text().includes("Shader Error")) errors.push(msg.text()); });
    // Mount the pier on the first encounter's clock. Rewinding an already
    // open panel can otherwise expire the restored line before its first frame.
    await page.clock.setFixedTime(lines.values().next().value!.started!);
    await openWorld(page, "hall");
    if (site === "stream") {
      await teleport(page, { x: 49, y: .5, z: 0 });
      await page.getByRole("button", { name: "실로폰 다리에서 낚시" }).click();
    } else await openPier(page, site === "north");
    const dialog = page.getByRole("dialog");
    for (const [fish, line] of lines) {
      await test.step(fish, async () => {
        await page.clock.setFixedTime(line.started!);
        await seedGuestLine(page, line);
        await expect(dialog.getByRole("button", { name: "줄 감기" })).toBeEnabled();
        await page.clock.setFixedTime(line.started! + line.encounter!.arrival + 100);
        await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
        await page.clock.setFixedTime(line.bite + 50);
        await expect(dialog.getByRole("status")).toHaveAttribute("data-phase", "bite");
        expect(line.encounter!.outcome).toBe("bite");
        await expect(dialog.getByRole("button", { name: "줄 감기", exact: true })).toBeEnabled();
        await page.keyboard.press("r");
        await expect(page.locator("[data-fishing-catch]")).toContainText(ko.neonFishing[fish]);
        const saved = await page.evaluate(async id => new Promise(resolve => {
          const open = indexedDB.open("kordi-neon-fishing-v1");
          open.onsuccess = () => {
            const db = open.result;
            const request = db.transaction("ledgers").objectStore("ledgers").get("guest");
            request.onsuccess = () => {
              resolve({ count: request.result.basket[id], sample: request.result.records[id].last });
              db.close();
            };
          };
        }), fish);
        expect(saved).toEqual({ count: 1, sample: specimen(fish, line.shadow, line.school!) });
        await expect.poll(() => page.evaluate(() => window.__kordi?.fishingView?.catchShownAt)).toBeDefined();
        await page.clock.setFixedTime(line.bite + 1950);
        await expect.poll(() => page.evaluate(() => window.__kordi?.fishingView?.heldFish)).toBe(fish);
        await page.clock.setFixedTime(line.end + 5000);
      });
    }
    expect(errors).toEqual([]);
  });
}
