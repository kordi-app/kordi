import { expect, test } from "@playwright/test";
import { openWorld, teleport } from "./world";

test("the Blender booth opens a forgiving one-button set with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const streetModel = page.waitForResponse((response) => response.url().endsWith("/world/models/neon-street.glb"));
  await openWorld(page, "neon");
  expect((await streetModel).ok()).toBe(true);
  await teleport(page, { x: -12, y: 0, z: 8.45 });
  await expect(page.getByRole("button", { name: /DJ 부스 열기/ })).toBeVisible();
  await page.keyboard.press("KeyE");

  await page.clock.install();
  const booth = page.getByRole("dialog", { name: "심야 DJ 부스" });
  await booth.getByRole("button", { name: "게임 시작" }).focus();
  await page.keyboard.press("Enter");
  await expect(booth.getByRole("button", { name: "비트 치기" })).toBeFocused();
  await page.keyboard.press("Space");
  await expect(booth.getByText("다음 비트를 노려 보세요!")).toBeVisible();

  await page.clock.fastForward(1950);
  await expect(booth.getByRole("button", { name: "지금!" })).toBeFocused();
  await page.keyboard.press("Space");
  await expect(booth.getByText(/점수 [1-9]/)).toBeVisible();
  await page.clock.fastForward(13_000);
  await expect(booth.getByText(/24개 중 1개 성공/)).toBeVisible({ timeout: 20_000 });
  await expect(booth.getByRole("button", { name: "다시 도전" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(booth).toBeHidden();
});
