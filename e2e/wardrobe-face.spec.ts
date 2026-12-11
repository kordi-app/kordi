import { expect, test } from "@playwright/test";
import { collectErrors, openWorld } from "./world";

test("the wardrobe shows each face and keeps the chosen expression after reload", async ({ page }) => {
  const errors = collectErrors(page);
  page.on("console", message => {
    if (/Shader Error|VALIDATE_STATUS false/.test(message.text())) errors.push(message.text());
  });
  await openWorld(page, "hall");
  const inventory = page.getByRole("dialog", { name: "인벤토리" });
  const faces = inventory.getByRole("region", { name: "얼굴", exact: true });
  await page.keyboard.press("KeyI");
  await inventory.getByRole("button", { name: "얼굴", exact: true }).click();
  await expect(faces.locator("[data-face-preview]")).toHaveCount(4);
  const basic = faces.getByRole("button", { name: /^기본 ·/ });
  const smile = faces.getByRole("button", { name: /^웃는 눈 ·/ });
  await expect(basic).toHaveAttribute("aria-pressed", "true");
  await expect(basic.locator("[data-face-preview]")).toHaveAttribute("data-face-preview", "default");
  await smile.click();
  await expect(smile).toHaveAttribute("aria-pressed", "true");
  await expect(inventory.getByRole("button", { name: "얼굴 · 웃는 눈" }).locator("[data-face-preview]"))
    .toHaveAttribute("data-face-preview", "smile");
  await page.keyboard.press("Escape");
  await expect(inventory).toBeHidden();

  await openWorld(page, "hall");
  await page.keyboard.press("KeyI");
  await inventory.getByRole("button", { name: "얼굴", exact: true }).click();
  await expect(smile).toHaveAttribute("aria-pressed", "true");
  expect(errors).toEqual([]);
});
