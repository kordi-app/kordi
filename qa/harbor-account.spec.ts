import { expect, test, type Page } from "@playwright/test";
import { collectErrors, openWorld, teleport, walkUntilMoved } from "../e2e/world";
import { HALL_FRONT_PIER } from "../src/widgets/piano-world/engine/hall-pier";
import { aimAtFish } from "../e2e/fishing-fixtures";
import { HALL_TAILOR } from "../src/widgets/piano-world/engine/hall-tailor";
import { NEON_STOPS } from "../src/widgets/piano-world/engine/neon-stops";
import { TAILOR_PRICES } from "../src/entities/character/model/tailor";
import { BAIT_OFFERS, FISH, type Fish } from "../src/widgets/piano-world/lib/neon-fishing";
import type { ApiSchema } from "../src/shared/api";

const HARBOR = "/api/backend/harbor/me";
const ACCOUNT = "/api/backend/users/me";
const GARMENT = "tide-sailor";
const PRICE = TAILOR_PRICES[GARMENT];
const shoppingBudget = PRICE + BAIT_OFFERS.bulk.price;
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

async function takeAction(page: Page, act: () => Promise<void>, receipt: string, alternative?: string) {
  const [response] = await Promise.all([
    // The player action is the only harbor writer in this context. Fetch's streaming
    // request body is not exposed consistently to Playwright, so verify the receipt instead.
    page.waitForResponse((response) => new URL(response.url()).pathname === HARBOR && response.request().method() === "POST"),
    act(),
  ]);
  expect(response.status(), `Harbor ${receipt} action status`).toBe(200);
  const body = (await response.json()) as Harbor;
  expect(alternative ? [receipt, alternative] : [receipt]).toContain(body.receipt?.type);
  return body;
}

test("member buys and equips a fishing-funded outfit and keeps it in a new browser session", async ({
  page, context, browser, baseURL,
}) => {
  test.setTimeout(8 * 60_000);
  const errors = collectErrors(page);
  const id = await test.step("sign in and start with an empty server wallet", async () => {
    const user = await signedInAccount(page);
    const initial = await ledger(page);
    expect(savedState(initial)).toEqual({ coins: 0, basket: {}, wardrobe: { owned: [], look: {} } });
    return user;
  });

  const proceeds = await test.step("catch enough fish at the front pier to buy an outfit", async () => {
    await enterWorld(page, "hall");
    await teleport(page, { x: HALL_FRONT_PIER.x, y: 0.067, z: HALL_FRONT_PIER.z });
    await expect.poll(() => page.evaluate(() => window.__kordi?.pos.z)).toBeCloseTo(HALL_FRONT_PIER.z);
    await walkUntilMoved(page, "ArrowDown", 0.7);
    await page.getByRole("button", { name: /피아노 앞바다 낚시/ }).click();
    const panel = page.getByRole("dialog", { name: "피아노 앞바다 낚시터" });

    // Stop once the actual haul covers the outfit and bait.
    let value = 0;
    let school: Pick<Ledger, "shy" | "replacements"> = { shy: {}, replacements: {} };
    for (let i = 0; value < shoppingBudget; i++) {
      await expect(panel.getByRole("button", { name: "낚싯줄 던지기" })).toBeEnabled();
      // Fish can swim outside the unbaited lure range between aiming and the server receiving the cast.
      await expect(async () => {
        const screen = await aimAtFish(page, school.shy, school.replacements);
        const result = await takeAction(page, () => page.mouse.click(screen.x, screen.y), "cast", "dry");
        if (result.ledger.cast?.encounter?.outcome === "stolen") {
          const reset = await takeAction(page, () => page.keyboard.press("r"), "early", "stolen");
          school = reset.ledger;
          throw new Error("Trying the next passing fish after a bait theft");
        }
        if (result.receipt?.type === "dry") {
          await takeAction(page, () => page.keyboard.press("r"), "retracted");
        }
        expect(result.receipt?.type).toBe("cast");
        // A live cast initially reports "searching". The later search can
        // resolve to a bait theft, which never enters the bite window.
        const quiet = panel.locator('[role="status"][data-phase="searching"]').filter({ hasText: "아직 반응이 없어요" });
        const outcome = panel.locator('[role="status"]:is([data-phase="bite"],[data-phase="stolen"])').or(quiet);
        await outcome.waitFor({ state: "visible", timeout: 30_000 });
        if (await quiet.isVisible()) {
          // A searching line stays in the water until the player acts on the hint.
          const reset = await takeAction(page, () => page.keyboard.press("r"), "retracted");
          school = reset.ledger;
          throw new Error("Trying another shadow after the quiet-water hint");
        }
        if (await outcome.getAttribute("data-phase") === "stolen") {
          await expect(panel.getByRole("button", { name: "낚싯줄 던지기" })).toBeEnabled();
          school = await ledger(page);
          throw new Error("Trying another fish after a delayed bait theft");
        }
      }).toPass({ timeout: 75_000 });
      const result = await takeAction(page, () => panel.getByRole("button", { name: "줄 감기", exact: true }).click(), "caught");
      const fish = FISH[result.receipt?.fish as Fish];
      expect(fish, "A successful reel identifies a catalog fish").toBeDefined();
      value += fish.price;
      school = result.ledger;
      await expect(panel.getByText(`어망 · ${i + 1}마리`)).toBeVisible();
    }
    expect(value).toBeGreaterThanOrEqual(shoppingBudget);
    return value;
  });

  await test.step("sell the catch to Mara and verify the credited balance", async () => {
    await enterWorld(page, "neon");
    const stall = NEON_STOPS.neonFishmonger;
    await teleport(page, { x: stall.x, y: 0, z: stall.z });
    await page.getByRole("button", { name: /어시장 상인과 거래/ }).click();
    const panel = page.getByRole("dialog");
    const sale = await takeAction(page, () => panel.getByRole("button", { name: new RegExp(`어망 비우고.*${proceeds} 노트`) }).click(), "sold");
    expect(sale.ledger.coins).toBe(proceeds);
    expect(sale.ledger.basket).toEqual({});
    await expect(panel.getByRole("button", { name: "어망이 비었어요" })).toBeDisabled();
    await page.keyboard.press("Escape");
    await page.keyboard.press("KeyI");
    const bag = page.getByRole("dialog", { name: "인벤토리" });
    await expect(bag.getByRole("img", { name: `${proceeds} 노트`, exact: true })).toBeVisible();
    await expect(bag.getByText(`${proceeds.toLocaleString("ko-KR")} 노트`, { exact: true })).toBeVisible();
    await test.info().attach("inventory-wallet", { body: await bag.screenshot(), contentType: "image/png" });
  });

  await test.step("buy a bulk pack at the tackle shop", async () => {
    await page.keyboard.press("Escape");
    const stall = NEON_STOPS.neonTackle;
    await teleport(page, { x: stall.x, y: 0, z: stall.z });
    await page.getByRole("button", { name: /낚시 장비 보기/ }).click();
    const panel = page.getByRole("dialog", { name: "부두 낚시용품점" });
    const offer = BAIT_OFFERS.bulk;
    const buy = panel.getByRole("button", { name: `떡밥 ${offer.quantity}개 구매 · ${offer.price} 노트` });
    const bought = await takeAction(page, () => buy.click(), "baitBought");
    expect(bought.ledger.coins).toBe(proceeds - offer.price);
    expect(bought.ledger.bait).toBe(offer.quantity);
    await expect(panel.getByText(`보유 떡밥 ${offer.quantity}개`)).toBeVisible();
  });

  const expected = {
    coins: proceeds - shoppingBudget,
    basket: {},
    wardrobe: { owned: [GARMENT], look: { garment: GARMENT } },
  };
  await test.step("buy and equip the sailor outfit at the tailor", async () => {
    await enterWorld(page, "hall");
    await teleport(page, { x: HALL_TAILOR.x, y: 0, z: HALL_TAILOR.customerZ });
    await page.getByRole("button", { name: /재단소 둘러보기/ }).click();
    const panel = page.getByRole("dialog");
    await panel.getByRole("button", { name: "의상", exact: true }).click();
    const buy = panel.getByRole("button", { name: `구매하고 장착 · ${PRICE} 노트` });
    const stale = await page.request.post(HARBOR, { data: { type: "buyFashion", item: GARMENT, quotedPrice: 36 } });
    expect(stale.status()).toBe(409);
    const unchanged = await ledger(page);
    expect(unchanged.coins).toBe(proceeds - BAIT_OFFERS.bulk.price);
    expect(unchanged.wardrobe.owned).not.toContain(GARMENT);
    const purchase = await takeAction(page, () => buy.click(), "bought");
    expect(savedState(purchase.ledger)).toEqual(expected);
    await expect(panel.getByRole("button", { name: "장착 중", exact: true })).toBeDisabled();
    expect(errors).toEqual([]);
  });

  await context.close();
  const fresh = await browser.newContext({ baseURL });
  try {
    await test.step("sign in from a fresh browser context and check the saved wallet and gear", async () => {
      expect(await fresh.cookies()).toEqual([]);
      const returning = await fresh.newPage();
      const returningErrors = collectErrors(returning);
      expect(await signedInAccount(returning)).toBe(id);
      const restored = await ledger(returning);
      expect(savedState(restored)).toEqual(expected);
      expect(restored.bait).toBe(BAIT_OFFERS.bulk.quantity);
      await enterWorld(returning, "hall");
      await returning.keyboard.press("KeyI");
      const bag = returning.getByRole("dialog");
      await expect(bag.getByRole("img", { name: `${expected.coins} 노트`, exact: true })).toBeVisible();
      await bag.getByRole("tab", { name: "아이템", exact: true }).click();
      await expect(bag.getByText(`${expected.coins.toLocaleString("ko-KR")} 노트`, { exact: true })).toBeVisible();
      const sailor = bag.getByRole("button", { name: /밀물 세일러복 ·/ });
      await expect(sailor).toHaveCount(0);
      await bag.getByRole("tab", { name: "의상", exact: true }).click();
      await expect(sailor).toHaveAttribute("aria-pressed", "true");
      expect(returningErrors).toEqual([]);
    });
  } finally {
    await fresh.close();
  }
});
