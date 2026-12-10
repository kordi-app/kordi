import { expect, test, type Page } from "@playwright/test";
import { collectErrors, openWorld, teleport, walkUntilMoved, where } from "../e2e/world";
import { HALL_FRONT_PIER } from "../src/widgets/piano-world/engine/hall-pier";
import { hallFishingTargetAt, HALL_AIM_RANGE, isFishingWater } from "../src/widgets/piano-world/engine/hall-shore";
import { SEA } from "../src/widgets/piano-world/engine/water";
import { oceanShadowPose, shadowsNear } from "../src/widgets/piano-world/fishing-water";
import { HALL_TAILOR } from "../src/widgets/piano-world/engine/hall-tailor";
import { NEON_STOPS } from "../src/widgets/piano-world/engine/neon-stops";
import { FISH, type Fish } from "../src/widgets/piano-world/lib/neon-fishing";
import type { ApiSchema } from "../src/shared/api";

const HARBOR = "/api/backend/harbor/me";
const ACCOUNT = "/api/backend/users/me";
const PRICE = 12;
const GARMENT = "tide-sailor";
type Harbor = ApiSchema<"Change">;
type Ledger = Harbor["ledger"];

async function signedInAccount(page: Page) {
  await page.goto("/ko/login?next=%2Fko%2Fme");
  await page.getByRole("button", { name: /Google로 계속하기/ }).click();
  await expect(page).toHaveURL(/\/ko\/me$/);
  const account = await page.request.get(ACCOUNT);
  await expect(account, "An actual authenticated API session was created").toBeOK();
  const body = (await account.json()) as ApiSchema<"UserResponse">;
  expect(body.email).toBe("qa@example.test");
  expect(body.id).toEqual(expect.any(Number));
  return body.id;
}

async function ledger(page: Page) {
  const response = await page.request.get(HARBOR);
  await expect(response).toBeOK();
  return ((await response.json()) as Harbor).ledger;
}

function savedState(ledger: Ledger) {
  const { coins, basket, wardrobe } = ledger;
  return { coins, basket, wardrobe };
}

async function enterWorld(page: Page, region: string) {
  const ticket = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/backend/world/ticket" && response.ok(),
  );
  await Promise.all([openWorld(page, region), ticket]);
}

async function aimAtFish(page: Page, shy: Ledger["shy"]) {
  const pos = await where(page);
  const water = (point: { x: number; z: number }) => isFishingWater(false, point);
  const homes = shadowsNear(pos, HALL_AIM_RANGE + 2, water);
  let castPoint: { x: number; y: number } | undefined;
  await expect(async () => {
    for (const home of homes) {
      const now = Date.now();
      if (shy[home.key] > now) continue;
      const target = oceanShadowPose(home, now, water, { x: 0, z: 0, facing: 0 });
      if (!hallFishingTargetAt(pos.x, pos.z, target)) continue;
      const screen = await page.evaluate(point => {
        const p = window.__kordi?.projectFishingPoint?.(point);
        const hit = p && document.elementFromPoint(p.x, p.y);
        return hit instanceof HTMLCanvasElement && !hit.closest('[role="dialog"]') ? p : null;
      }, { ...target, y: SEA.level });
      if (!screen) continue;
      await page.mouse.move(screen.x, screen.y);
      const landing = await page.evaluate(() => new Promise<{ x: number; z: number } | null>(resolve => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve(window.__kordi?.fishingView?.landing ?? null)));
      }));
      // A deck edge or a rock can hide a fish even when its world position projects onto the canvas.
      if (landing && Math.hypot(landing.x - target.x, landing.z - target.z) < 0.35) {
        castPoint = screen;
        return;
      }
    }
    throw new Error("No reachable fish under the cast marker");
  }).toPass({ timeout: 55_000, intervals: [150, 300] });
  return castPoint!;
}

async function takeAction(page: Page, act: () => Promise<void>, receipt: string) {
  const [response] = await Promise.all([
    // The player action is the only harbor writer in this context. Fetch's streaming
    // request body is not exposed consistently to Playwright, so verify the receipt instead.
    page.waitForResponse((response) => new URL(response.url()).pathname === HARBOR && response.request().method() === "POST"),
    act(),
  ]);
  expect(response.status(), `Harbor ${receipt} action status`).toBe(200);
  const body = (await response.json()) as Harbor;
  expect(body.receipt?.type).toBe(receipt);
  return body;
}

test("member buys and equips a fishing-funded outfit and keeps it in a new browser session", async ({
  page, context, browser, baseURL,
}) => {
  const errors = collectErrors(page);
  const id = await test.step("sign in and start with an empty server wallet", async () => {
    const user = await signedInAccount(page);
    expect(savedState(await ledger(page))).toEqual({ coins: 0, basket: {}, wardrobe: { owned: [], look: {} } });
    return user;
  });

  const proceeds = await test.step("catch two fish at the front pier using the live account", async () => {
    await enterWorld(page, "hall");
    await teleport(page, { x: HALL_FRONT_PIER.x, y: 0.067, z: HALL_FRONT_PIER.z });
    await expect.poll(() => page.evaluate(() => window.__kordi?.pos.z)).toBeCloseTo(HALL_FRONT_PIER.z);
    await walkUntilMoved(page, "ArrowDown", 0.7);
    await page.getByRole("button", { name: /피아노 앞바다 낚시/ }).click();
    const panel = page.getByRole("dialog", { name: "피아노 앞바다 낚시터" });

    // Every two front-pier catches cover the outfit, without controlling server RNG.
    let value = 0;
    let shy: Ledger["shy"] = {};
    for (let i = 0; i < 2; i++) {
      await expect(panel.getByRole("button", { name: "낚싯줄 던지기" })).toBeEnabled();
      const screen = await aimAtFish(page, shy);
      await takeAction(page, () => page.mouse.click(screen.x, screen.y), "cast");
      await expect(panel.getByText("입질이다! 지금 감으세요!")).toBeVisible();
      const result = await takeAction(page, () => panel.getByRole("button", { name: "줄 감기" }).click(), "caught");
      const fish = FISH[result.receipt?.fish as Fish];
      expect(fish, "A successful reel identifies a catalog fish").toBeDefined();
      value += fish.price;
      shy = result.ledger.shy;
      await expect(panel.getByText(`어망 · ${i + 1}마리`)).toBeVisible();
    }
    expect(value).toBeGreaterThanOrEqual(PRICE);
    return value;
  });

  await test.step("sell the catch to Mara and verify the credited balance", async () => {
    await enterWorld(page, "neon");
    const stall = NEON_STOPS.neonFishmonger;
    await teleport(page, { x: stall.x, y: 0, z: stall.z });
    await page.getByRole("button", { name: /어시장 상인과 거래/ }).click();
    const panel = page.getByRole("dialog");
    const sale = await takeAction(page, () => panel.getByRole("button", { name: `어망 비우고 ${proceeds}주화 받기` }).click(), "sold");
    expect(sale.ledger.coins).toBe(proceeds);
    expect(sale.ledger.basket).toEqual({});
    await expect(panel.getByRole("button", { name: "어망이 비었어요" })).toBeDisabled();
  });

  const expected = {
    coins: proceeds - PRICE,
    basket: {},
    wardrobe: { owned: [GARMENT], look: { garment: GARMENT } },
  };
  await test.step("buy and equip the sailor outfit at the tailor", async () => {
    await enterWorld(page, "hall");
    await teleport(page, { x: HALL_TAILOR.x, y: 0, z: HALL_TAILOR.customerZ });
    await page.getByRole("button", { name: /재단소 둘러보기/ }).click();
    const panel = page.getByRole("dialog");
    await panel.getByRole("button", { name: "의상", exact: true }).click();
    const purchase = await takeAction(page, () => panel.getByRole("button", { name: /12개로 구매하고 장착/ }).click(), "bought");
    expect(savedState(purchase.ledger)).toEqual(expected);
    await expect(panel.getByRole("button", { name: "장착 중", exact: true })).toBeDisabled();
    expect(errors).toEqual([]);
  });

  await test.step("sign in from a fresh browser context and check the saved wallet and gear", async () => {
    await context.close();
    const fresh = await browser.newContext({ baseURL });
    try {
      expect(await fresh.cookies()).toEqual([]);
      const returning = await fresh.newPage();
      const returningErrors = collectErrors(returning);
      expect(await signedInAccount(returning)).toBe(id);
      expect(savedState(await ledger(returning))).toEqual(expected);
      await enterWorld(returning, "hall");
      await returning.keyboard.press("KeyI");
      const bag = returning.getByRole("dialog");
      await bag.getByRole("button", { name: "의상", exact: true }).click();
      await expect(bag.getByRole("button", { name: /밀물 세일러복 ·/ })).toHaveAttribute("aria-pressed", "true");
      expect(returningErrors).toEqual([]);
    } finally {
      await fresh.close();
    }
  });
});
