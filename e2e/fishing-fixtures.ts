import { expect, type Page } from "@playwright/test";
import { hallFishingTargetAt, HALL_AIM_RANGE, isFishingWater } from "../src/widgets/piano-world/engine/hall-shore";
import { SEA } from "../src/widgets/piano-world/engine/water";
import { oceanShadowPose, schoolNear, type Replacements } from "../src/widgets/piano-world/fishing-water";
import { HALL_FRONT_PIER, HALL_PIER } from "../src/widgets/piano-world/engine/hall-pier";
import { emptyFishingLedger, type CatchRound, type FishingCast } from "../src/widgets/piano-world/lib/neon-fishing";
import { teleport, walkUntilMoved, where } from "./world";

export async function openPier(page: Page, north: boolean) {
  const pier = north ? HALL_PIER : HALL_FRONT_PIER;
  await teleport(page, { x: pier.x, y: 0.067, z: pier.z });
  await expect.poll(() => page.evaluate(() => window.__kordi?.pos.z)).toBeCloseTo(pier.z);
  await walkUntilMoved(page, north ? "ArrowUp" : "ArrowDown", 0.7);
  await page.getByRole("button", { name: north ? /그랜드홀 바다낚시/ : /피아노 앞바다 낚시/ }).click();
  return page.getByRole("dialog");
}

/** Restore a guest ledger and notify the mounted fishing panel as another tab would. */
export async function seedGuestLine(page: Page, cast: FishingCast | null, bait = 0, tourney: CatchRound | null = null) {
  await page.evaluate(async ({ ledger, cast, bait }) => {
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open("kordi-neon-fishing-v1");
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction("ledgers", "readwrite");
        tx.objectStore("ledgers").put({ ...ledger, cast, bait }, "guest");
        tx.onerror = () => reject(tx.error);
        tx.oncomplete = () => { db.close(); resolve(); };
      };
    });
    const channel = new BroadcastChannel("kordi-harbor-update");
    channel.postMessage("guest");
    channel.close();
  }, { ledger: { ...emptyFishingLedger(), tourney }, cast, bait });
}

export async function aimAtFish(page: Page, shy: Record<string, number> = {}, replacements?: Replacements) {
  const pos = await where(page);
  const water = (point: { x: number; z: number }) => isFishingWater(false, point);
  const site = pos.z < (SEA.zMin + SEA.zMax) / 2 ? "north" : "front";
  let castPoint: { x: number; y: number } | undefined;
  await expect(async () => {
    const now = Date.now();
    for (const home of schoolNear(site, pos, HALL_AIM_RANGE + 2, now, water, undefined, replacements)) {
      if (shy[home.key] > now) continue;
      const pose = oceanShadowPose(home, now, home.water, { x: 0, z: 0, facing: 0 });
      const target = { x: pose.x + 1.2 * Math.sin(pose.facing), z: pose.z + 1.2 * Math.cos(pose.facing) };
      if (!home.water(target) || !hallFishingTargetAt(pos.x, pos.z, target)) continue;
      const screen = await page.evaluate(point => {
        const p = window.__kordi?.projectFishingPoint?.(point);
        const hit = p && document.elementFromPoint(p.x, p.y);
        return hit instanceof HTMLCanvasElement && !hit.closest('[role="dialog"]') ? p : null;
      }, { ...target, y: SEA.level });
      if (!screen) continue;
      await page.mouse.move(screen.x, screen.y);
      const landing = await page.evaluate(() => new Promise<{ x: number; z: number } | null>(resolve => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve(window.__kordi?.fishingView?.landing ?? null)));
      }));
      // A deck edge or a rock can hide a fish even when its world position projects onto the canvas.
      if (landing && Math.hypot(landing.x - target.x, landing.z - target.z) < 0.35) {
        castPoint = screen;
        return;
      }
    }
    throw new Error("No reachable fish under the cast marker");
  }).toPass({ timeout: 55_000, intervals: [150, 300] });
  return castPoint!;
}
