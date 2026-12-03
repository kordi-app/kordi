import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });

test("open accompaniment from home and replay without scrolling on a phone", async ({ page }) => {
  await page.goto("/ko", { waitUntil: "domcontentloaded" });
  const shortcuts = page.getByRole("navigation", { name: "연습 바로가기" });
  await expect(shortcuts.getByRole("link", { name: "자유 연주" })).toHaveAttribute("href", /\/piano$/);
  await shortcuts.getByRole("link", { name: "반주 시작" }).click();

  await page.getByRole("combobox", { name: "반주 과제" }).selectOption("jazz");
  const keyboard = page.getByRole("group", { name: "피아노 건반" });
  const keyboardY = async () => (await keyboard.boundingBox())!.y;
  const restingY = await keyboardY();
  const chord = page.getByRole("region", { name: "코드 진행" }).locator("[data-current-chord]");
  await expect(chord).toHaveText("Dm7");
  await expect(page.getByRole("button", { name: "안내 없이 연주" })).toBeInViewport();
  const bounds = (await keyboard.boundingBox())!;
  expect(bounds.y).toBeGreaterThanOrEqual(0);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(640);
  await page.getByRole("button", { name: "안내 없이 연주" }).click();
  await expect(chord).toHaveText("G7");

  const result = page.getByRole("region", { name: "연습 결과" });
  await expect(result).toBeVisible();
  expect(Math.abs(await keyboardY() - restingY)).toBeLessThan(2);
  await expect(result.getByRole("button", { name: "다시 연주" })).toBeInViewport();
  await result.getByRole("button", { name: "마디별 결과" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("listitem")).toHaveCount(3);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  await result.getByRole("button", { name: "다시 연주" }).click();
  await expect(page.getByRole("status").filter({ hasText: "안내 없이 연주" })).toBeVisible();
  await page.getByRole("button", { name: "정지" }).click();
});
