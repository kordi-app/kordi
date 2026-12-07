import { expect, test } from "@playwright/test";
import { neonCell, MURAL_PADS, CATHEDRAL_BELLS, ECHO_ALCOVE, JAZZ_SPOTS, LOUNGE_RECORDS, LOUNGE_REPLY } from "../src/widgets/piano-world/engine/venue-play";
import { openWorld, teleport } from "./world";

test("Neon pads answer without opening a game dialog", async ({ page }) => {
  const asset = page.waitForResponse((response) => response.url().endsWith("/world/models/music-neon.glb"));
  await openWorld(page, "neon");
  expect((await asset).ok()).toBe(true);
  await teleport(page, { ...neonCell(0, 1), y: 0 });
  await expect(page.getByRole("status").filter({ hasText: "한 박자가 켜지거나 꺼져요" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__kordi!.voices.some((v) => v.id === "xylophone" && v.midi === 48))).toBe(true);
  await teleport(page, { ...MURAL_PADS[2], y: 0 });
  await expect(page.getByRole("status").filter({ hasText: "벽의 색과 무늬가 바뀌어요" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__kordi!.voices.some((v) => v.id === "crystal" && v.midi === 67))).toBe(true);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("the cathedral bells and the echo alcove answer independently", async ({ page }) => {
  await openWorld(page, "cathedral");
  await teleport(page, { ...CATHEDRAL_BELLS[1], y: 0 });
  await expect.poll(() => page.evaluate(() => window.__kordi!.voices.some((v) => v.id === "bell" && v.midi === 57))).toBe(true);
  await teleport(page, { ...ECHO_ALCOVE, y: 0 });
  await expect(page.getByRole("status").filter({ hasText: "메아리로 돌아와요" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__kordi!.voices.filter((v) => v.id === "pipe").length)).toBeGreaterThanOrEqual(3);
});

test("the lounge mix stations and the answer at the counter are discoverable", async ({ page }) => {
  await openWorld(page, "lounge");
  await teleport(page, { ...JAZZ_SPOTS[0], y: 0 });
  await expect(page.getByRole("status").filter({ hasText: "귀를 기울여" })).toBeVisible();
  await teleport(page, { ...JAZZ_SPOTS[3], y: 0 });
  await expect.poll(() => page.evaluate(() => ({
    region: window.__kordi!.region, atRoom: window.__kordi!.pos.z > 11,
  }))).toEqual({ region: "lounge", atRoom: true });
  await teleport(page, { ...LOUNGE_RECORDS[1], y: 0 });
  await expect(page.getByRole("status").filter({ hasText: "보사노바 음반" })).toBeVisible();
  await teleport(page, { ...LOUNGE_REPLY, y: 0 });
  await expect(page.getByRole("status").filter({ hasText: "짧게 응답해요" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__kordi!.voices.some((v) => v.id === "harp" && v.midi === 70))).toBe(true);
});
