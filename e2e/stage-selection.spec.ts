import { expect, test } from "@playwright/test";
import { COURSES } from "../src/widgets/piano-world/engine/course";
import { isle, LOST_NOTES } from "../src/widgets/piano-world/engine/dream-sea";
import { collectErrors, openWorld, seedGuest, teleport, waitForRegion, where } from "./world";

test("choose an earlier stage at its start, retain the highest stage and earn no duplicate", async ({ page }) => {
  const errors = collectErrors(page);
  await seedGuest(page, { bests: { clouds: 1, night: 1, ruins: 1 } });
  await openWorld(page, "lagoon");
  await expect(page.getByRole("progressbar", { name: "4단계 · 달빛 해파리 정원", exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "연습 바로가기" })).toHaveCount(0);
  await expect(page.locator("[data-world-item]")).toHaveCount(0);
  const select = page.getByRole("button", { name: "단계 선택", exact: true });
  await select.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "점프맵 단계 선택" });
  await expect(dialog.getByText("최고 4단계")).toBeVisible();
  await expect(dialog.getByRole("button", { name: /4단계/ })).toHaveAttribute("aria-current", "location");
  await expect(dialog.getByRole("button", { name: /5단계/ })).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(select).toBeFocused();
  await select.click();
  await dialog.getByRole("button", { name: /3단계/ }).click();
  await waitForRegion(page, "ruins");
  await expect(page.getByRole("progressbar", { name: "3단계 · 폭풍의 신전", exact: true })).toBeVisible();
  await expect.poll(async () => (await where(page)).y).toBeCloseTo(0);
  await page.reload();
  await waitForRegion(page, "ruins");
  await expect.poll(async () => (await where(page)).y).toBeCloseTo(0);
  const course = COURSES.ruins;
  for (const p of [course.platforms[0], course.platforms[course.goalIndex]]) {
    await teleport(page, { x: p.x, y: p.y, z: p.z });
    await expect.poll(async () => (await where(page)).y).toBeCloseTo(p.y);
  }
  await expect(page.getByText("점프맵 완주!")).toBeVisible();
  await expect(page.locator("[data-world-item]")).toHaveCount(0);
  await select.click();
  await dialog.getByRole("button", { name: /4단계/ }).click();
  await waitForRegion(page, "lagoon");
  expect(errors).toEqual([]);
});

test("a new pet uses the same art as the bag and respects reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await seedGuest(page, { dreamFound: true });
  await openWorld(page, "whale");
  for (const note of LOST_NOTES) {
    await teleport(page, { x: note.x, y: note.y - .95, z: note.z });
    await page.waitForFunction(() => !window.__kordi?.teleport);
  }
  const summit = isle("summit");
  await teleport(page, { x: summit.x, y: summit.top, z: summit.z });
  const notice = page.locator('[data-world-item="moon-whale"]');
  await expect(notice).toContainText("펫 획득");
  await expect(notice).toContainText("아기 달고래");
  await expect(notice.locator('[style*="moon-whale.webp"]')).toBeVisible();
  expect(await notice.evaluate(node => node.parentElement!.getAnimations().length)).toBe(0);
});
