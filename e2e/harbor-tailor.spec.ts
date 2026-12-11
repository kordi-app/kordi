import { expect, test } from "@playwright/test";
import { NEON_STOPS } from "../src/widgets/piano-world/engine/neon-stops";
import { HALL_TAILOR } from "../src/widgets/piano-world/engine/hall-tailor";
import { collectErrors, openWorld, teleport } from "./world";

test("fish proceeds buy a fitted outfit that stays in the bag on reload", async ({ page }) => {
  const errors = collectErrors(page);
  await page.addInitScript(() => localStorage.setItem(
    "kordi:v1:world.guest-outfit",
    JSON.stringify({ hat: "beret", accessory: "scarf" }),
  ));
  // Install the pre-wardrobe save before the current world first reads this guest's bag.
  await page.route("**/legacy-save", (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html>" }), { times: 1 });
  await page.goto("/legacy-save");
  await page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open("kordi-neon-fishing-v1", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("ledgers");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction("ledgers", "readwrite");
        tx.objectStore("ledgers").put({ coins: 0, basket: { smelt: 2 }, upgraded: false, cast: null }, "guest");
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onabort = () => reject(tx.error);
      };
    });
  });
  const models = ["kordi", "beret", "scarf"].map(id =>
    page.waitForResponse(response => response.url().endsWith(`/wardrobe/${id}.glb`), { timeout: 120_000 }),
  );
  await openWorld(page, "neon");
  for (const response of await Promise.all(models)) expect(response.ok()).toBe(true);
  const inventory = page.getByRole("dialog", { name: "인벤토리" });
  const fishTab = inventory.getByRole("tab", { name: "어망", exact: true });
  const basket = inventory.getByRole("tabpanel", { name: "어망", exact: true });
  await page.keyboard.press("KeyI");
  await inventory.getByRole("tab", { name: "장비", exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(fishTab).toBeFocused();
  await expect(basket.getByRole("status")).toHaveText("총 2마리");
  const smelt = basket.getByRole("listitem").filter({ hasText: "은빛 빙어" });
  await expect(smelt.getByText("2마리", { exact: true })).toBeVisible();
  await expect.poll(() => smelt.locator("img").evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await page.keyboard.press("Escape");
  await expect(inventory).toBeHidden();

  const vendor = NEON_STOPS.neonFishmonger;
  await teleport(page, { x: vendor.x, y: 0, z: vendor.z });
  await page.getByRole("button", { name: /어시장 상인과 거래/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: /어망 비우고/ }).click();
  await expect(dialog.getByText(/주화 12개를 받았어요/)).toBeVisible();
  await dialog.getByRole("button", { name: "닫기", exact: true }).click();
  await page.keyboard.press("KeyI");
  await fishTab.click();
  await expect(basket.getByText("어망이 비었어요")).toBeVisible();
  await expect(basket.getByRole("status")).toHaveText("총 0마리");
  await expect(smelt).toHaveCount(0);

  await openWorld(page, "hall");
  await teleport(page, { x: HALL_TAILOR.x, y: 0, z: HALL_TAILOR.customerZ });
  await page.getByRole("button", { name: /재단소 둘러보기/ }).click();
  await expect(dialog.getByRole("heading", { name: "파도실 재단소" })).toBeVisible();
  await dialog.getByRole("button", { name: "머리장식", exact: true }).click();
  await dialog.getByRole("button", { name: /천구의 관/ }).click();
  await expect(dialog.getByRole("button", { name: /70개로 구매/ })).toBeDisabled();
  await dialog.getByRole("button", { name: "의상", exact: true }).click();
  const outfit = page.waitForResponse(response => response.url().endsWith("/wardrobe/tide-sailor.glb"));
  await dialog.getByRole("button", { name: /12개로 구매하고 장착/ }).click();
  expect((await outfit).ok()).toBe(true);
  await expect(dialog.getByRole("button", { name: "장착 중" })).toBeDisabled();
  await page.keyboard.press("Escape");
  await openWorld(page, "hall");
  await page.keyboard.press("KeyI");
  await dialog.getByRole("button", { name: "의상", exact: true }).click();
  const garment = dialog.getByRole("button", { name: /밀물 세일러복 ·/ });
  await expect(garment).toHaveAttribute("aria-pressed", "true");
  await garment.click();
  await expect(garment).toHaveAttribute("aria-pressed", "false");
  await garment.click();
  await expect(garment).toHaveAttribute("aria-pressed", "true");
  expect(errors).toEqual([]);
});
