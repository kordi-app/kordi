import { expect, test, type Page } from "@playwright/test";
import { openWorld } from "../e2e/world";
import type { ApiSchema } from "../src/shared/api";

const character = "/api/backend/characters/me";

async function openMemberBag(page: Page) {
  await page.goto("/ko/login?next=%2Fko%2Fme");
  await page.getByRole("button", { name: /Google로 계속하기/ }).click();
  await expect(page).toHaveURL(/\/ko\/me$/);
  const response = await page.request.get(character);
  await expect(response).toBeOK();
  const profile = (await response.json()) as ApiSchema<"CharacterResponse">;
  expect(profile.weapons.filter(weapon => weapon.id === "cadence")).toEqual([
    expect.objectContaining({ equipped: true, speed: "normal" }),
  ]);
  await openWorld(page, "neon");
  await page.keyboard.press("KeyI");
  const bag = page.getByRole("dialog", { name: "인벤토리" });
  await bag.getByRole("tab", { name: "무기", exact: true }).click();
  const swords = bag.getByRole("listitem").filter({ hasText: "카덴스" });
  await expect(swords).toHaveCount(1);
  await expect(swords.getByText("장착 중")).toBeVisible();
  await bag.getByRole("tab", { name: "의상", exact: true }).click();
  return { bag, profile };
}

async function toggleBeret(page: Page, label: string) {
  const saved = page.waitForResponse(response =>
    new URL(response.url()).pathname === character && response.request().method() === "PUT");
  await page.getByRole("button", { name: label, exact: true }).click();
  expect((await saved).ok()).toBe(true);
}

test("the starter sword stays unique and a hat equipped in the bag survives a fresh sign-in", async ({
  page, browser, baseURL,
}) => {
  await openMemberBag(page);
  await toggleBeret(page, "베레모 · 장착");
  await page.close();
  const fresh = await browser.newContext({ baseURL, locale: "ko-KR" });
  try {
    const other = await fresh.newPage();
    const { bag, profile } = await openMemberBag(other);
    expect(profile.appearance.hat).toBe("beret");
    await expect(bag.getByRole("button", { name: "베레모 · 해제" }).getByText("장착 중")).toBeVisible();
    await toggleBeret(other, "베레모 · 해제");
    await expect(bag.getByRole("button", { name: "베레모 · 장착" })).toBeVisible();
  } finally {
    await fresh.close();
  }
});
