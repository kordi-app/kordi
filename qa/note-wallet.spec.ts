import { expect, test } from "@playwright/test";
import { openWorld } from "../e2e/world";

test("the HUD counts up between wallet snapshots and applies spending or reduced motion immediately", async ({ page }) => {
  await page.goto("/ko/login?next=%2Fko%2Fme");
  await page.getByRole("button", { name: /Google로 계속하기/ }).click();
  await expect(page).toHaveURL(/\/ko\/me$/);
  // Vary only the displayed read response. Never fund or mutate the shared QA account.
  let coins = 15;
  await page.route("**/api/backend/harbor/me", async route => {
    const response = await route.fetch();
    const json = await response.json();
    json.ledger.coins = coins;
    await route.fulfill({ response, json });
  });
  await openWorld(page, "hall");
  const wallet = page.locator("[data-world-status] [role=img]");
  await expect(wallet.locator('img[src="/world/currency/note.png"]')).toBeVisible();
  await expect(wallet).toHaveText("15");
  const update = async (target: number) => {
    coins = target;
    const text = target.toLocaleString("ko-KR");
    return wallet.evaluate((el, end) => new Promise<string[]>(resolve => {
      const frames: string[] = [];
      const observer = new MutationObserver(() => {
        frames.push(el.textContent ?? "");
        if (el.textContent === end) {
          observer.disconnect();
          resolve(frames);
        }
      });
      observer.observe(el, { childList: true, subtree: true, characterData: true });
      window.dispatchEvent(new Event("focus"));
    }), text);
  };
  const frames = await update(10000);
  expect(frames.length).toBeGreaterThan(1);
  expect(frames.at(-1)).toBe("10,000");
  expect(frames.every(frame => /^[\d,]+$/.test(frame))).toBe(true);
  await expect(wallet).toHaveAccessibleName("10,000 노트");
  await test.info().attach("wallet", { body: await page.screenshot(), contentType: "image/png" });
  expect(await update(0)).toEqual(["0"]);
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await update(120)).toEqual(["120"]);
});
