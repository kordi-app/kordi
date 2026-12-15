import { expect, test } from "@playwright/test";
import { NEON_STOPS } from "../src/widgets/piano-world/engine/neon-stops";
import { HALL_TAILOR } from "../src/widgets/piano-world/engine/hall-tailor";
import { collectErrors, openWorld, teleport } from "./world";

test("guest fishing survives while legacy browser funds and paid outfits do not unlock trading", async ({ page }) => {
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
        tx.objectStore("ledgers").put({ coins: 500, basket: { smelt: 2 }, upgraded: true, cast: null, wardrobe: { owned: ["tide-sailor"], look: { garment: "tide-sailor" } } }, "guest");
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
  const fishTab = inventory.getByRole("tab", { name: "아이템", exact: true });
  const basket = inventory.getByRole("tabpanel", { name: "아이템", exact: true });
  await page.keyboard.press("KeyI");
  await expect(inventory.getByText("잔액", { exact: true })).toHaveCount(0);
  await inventory.getByRole("tab", { name: "의상", exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(fishTab).toBeFocused();
  const smelt = basket.getByRole("listitem").filter({ hasText: "은빛 빙어" });
  await expect(smelt.getByText("×2", { exact: true })).toBeVisible();
  await expect.poll(() => smelt.locator("img").evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await page.keyboard.press("Escape");
  await expect(inventory).toBeHidden();

  const vendor = NEON_STOPS.neonFishmonger;
  await teleport(page, { x: vendor.x, y: 0, z: vendor.z });
  await page.getByRole("button", { name: /어시장 상인과 거래/ }).click();
  const dialog = page.getByRole("dialog");
  const sale = dialog.getByRole("button", { name: /어망 비우고/ });
  await expect(sale).toBeDisabled();
  await expect(sale.getByRole("img", { name: /[0-9]+ 노트/ })).toBeVisible();
  await expect(sale).not.toContainText("노트");
  await expect(dialog.getByRole("link", { name: "로그인" })).toBeVisible();

  await openWorld(page, "hall");
  await teleport(page, { x: HALL_TAILOR.x, y: 0, z: HALL_TAILOR.customerZ });
  const shop = page.getByRole("button", { name: /재단소 둘러보기/ });
  await expect(shop).toHaveAttribute("aria-keyshortcuts", "E");
  await shop.click();
  await expect(dialog.getByRole("heading", { name: "파도실 재단소" })).toBeVisible();
  await dialog.getByRole("button", { name: "머리장식", exact: true }).click();
  const crown = dialog.getByRole("button", { name: /천구의 관/ });
  await crown.click();
  await expect(crown).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.getByRole("heading", { name: "천구의 관" })).toBeVisible();
  await expect(dialog.getByRole("link", { name: "로그인" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: /구매하고 장착/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.keyboard.press("KeyI");
  await dialog.getByRole("tab", { name: "의상", exact: true }).click();
  await expect(dialog.getByRole("button", { name: /밀물 세일러복 ·/ })).toHaveCount(0);
  expect(errors).toEqual([]);
});
