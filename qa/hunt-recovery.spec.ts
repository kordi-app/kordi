import { expect, test, type Page } from "@playwright/test";
import { openWorld, waitForRegion, where } from "../e2e/world";

const endpoint = "/api/backend/harbor/me/defeat";

async function login(page: Page) {
  await page.goto("/ko/login?next=%2Fko%2Fme");
  await page.getByRole("button", { name: /Google로 계속하기/ }).click();
  await expect(page).toHaveURL(/\/ko\/me$/);
}

async function atVillage(page: Page) {
  await waitForRegion(page, "yeoul");
  await expect(page).toHaveURL(/[?&]region=yeoul(?:&|$)/);
  const arrival = await where(page);
  expect(arrival.x).toBeCloseTo(4);
  expect(arrival.z).toBeCloseTo(-14.5);
  await expect.poll(async () => (await (await page.request.get(endpoint)).json()).down).toBe(false);
}

test("reload on the fatal hit returns to Yeoul even if the fall request is lost", async ({ page }) => {
  await login(page);
  await openWorld(page, "meadow");
  const before = await (await page.request.get(endpoint)).json();
  const fall = page.waitForRequest(request => request.url().endsWith(endpoint)
    && request.method() === "POST" && request.postDataJSON().event === "FALL", { timeout: 100_000 });
  await page.route("**/harbor/me/defeat", route => {
    const request = route.request();
    if (request.method() === "POST" && request.postDataJSON().event === "FALL") return route.abort();
    return route.continue();
  });
  // Slimes roam away from a stationary player. Follow a loop within one spawn's
  // roaming radius and let the real contact, invulnerability and fall ticks run.
  await page.evaluate(() => {
    let step = 0;
    function approach() {
      const game = window.__kordi;
      if (game?.region !== "meadow") return;
      const angle = step++ * Math.PI / 5;
      game.teleport = { x: 1.65 + Math.cos(angle) * 1.25, y: 2.82, z: -16.5 + Math.sin(angle) * 1.25 };
      requestAnimationFrame(approach);
    }
    approach();
  });
  await fall;
  await page.reload();
  await atVillage(page);
  await expect.poll(async () => (await (await page.request.get(endpoint)).json()).generation)
    .toBe(before.generation + 1);
  await expect(page.locator("[data-world-status] [role=img]")).toHaveText("0 노트");
  const ledger = await page.request.get("/api/backend/harbor/me");
  expect((await ledger.json()).ledger.coins).toBe(0);
  await openWorld(page, "pasture");
  await page.reload();
  await waitForRegion(page, "pasture");
});

test("a fresh browser sees the member's unresolved defeat even on a different link", async ({ page, browser, baseURL }) => {
  await login(page);
  const { generation } = await (await page.request.get(endpoint)).json();
  const result = await page.request.post(endpoint, { data: { event: "FALL", generation } });
  expect(await result.json()).toEqual({ generation, down: true });
  const other = await browser.newPage({ baseURL, locale: "ko-KR" });
  try {
    await login(other);
    await other.goto("/ko?quality=minimal");
    await atVillage(other);
  } finally {
    await other.close();
  }
});
