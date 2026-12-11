import { expect, test, type Page } from "@playwright/test";
import { openWorld, teleport } from "../e2e/world";
import { SALON_ROOM } from "../src/widgets/piano-world/engine/neon-salon";

async function signInAtMirror(page: Page) {
  await page.goto("/ko/login?next=%2Fko%2Fme");
  await page.getByRole("button", { name: /Google로 계속하기/ }).click();
  await expect(page).toHaveURL(/\/ko\/me$/);
  await openWorld(page, "salon");
  await teleport(page, { x: 0, y: 0, z: SALON_ROOM.mirror.z + 1 });
  await page.getByRole("button", { name: /거울 보기/ }).click();
  return page.getByRole("dialog", { name: "스타일링 거울" });
}

test("the salon stores the member's chosen look across independent browser sessions", async ({ page, browser, baseURL }) => {
  const mirror = await signInAtMirror(page);
  await mirror.getByRole("button", { name: "라일락" }).click();
  await mirror.getByRole("button", { name: "반짝 눈" }).click();
  const saved = page.waitForResponse(response =>
    new URL(response.url()).pathname === "/api/backend/characters/me" && response.request().method() === "PUT");
  await mirror.getByRole("button", { name: "외형 적용" }).click();
  expect((await saved).ok()).toBe(true);
  const fresh = await browser.newContext({ baseURL });
  try {
    const other = await fresh.newPage();
    const restored = await signInAtMirror(other);
    await expect(restored.getByRole("button", { name: "라일락" })).toHaveAttribute("aria-pressed", "true");
    await expect(restored.getByRole("button", { name: "반짝 눈" })).toHaveAttribute("aria-pressed", "true");
  } finally { await fresh.close(); }
});
