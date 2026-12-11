import { expect, test } from "@playwright/test";
import { HALL_PIER, HALL_FRONT_PIER } from "../src/widgets/piano-world/engine/hall-pier";
import { aimAtFish } from "./fishing-fixtures";
import { FISH_BY_SITE } from "../src/widgets/piano-world/lib/fishing-catalog";
import { NEON_STOPS } from "../src/widgets/piano-world/engine/neon-stops";
import { collectErrors, openWorld, teleport, waitForRegion, walkUntilMoved } from "./world";

test("the Grand Hall sea catch reaches the Neon fishmonger through the portal", async ({ page }) => {
  const errors = collectErrors(page);
  await openWorld(page, "hall");
  await teleport(page, { x: HALL_PIER.x, y: 0.067, z: HALL_PIER.z });
  await expect.poll(() => page.evaluate(() => window.__kordi?.pos.z)).toBeCloseTo(HALL_PIER.z);
  await walkUntilMoved(page, "ArrowUp", 0.7);
  await page.getByRole("button", { name: /그랜드홀 바다낚시/ }).click();
  const panel = page.getByRole("dialog");
  const target = await aimAtFish(page);
  await page.mouse.click(target.x, target.y);
  await panel.getByText("입질이다! 지금 감으세요!").waitFor();
  await page.keyboard.press("r");
  await expect(panel.getByText(/낚시 성공!/)).toBeVisible();
  await panel.getByRole("button", { name: "닫기" }).click();

  await teleport(page, { x: -22, y: 0, z: 8 });
  await waitForRegion(page, "neon");
  const stall = NEON_STOPS.neonFishmonger;
  await teleport(page, { x: stall.x, y: 0, z: stall.z });
  await page.getByRole("button", { name: /어시장 상인과 거래/ }).click();
  await expect(panel.getByRole("button", { name: /어망 비우고/ })).toBeDisabled();
  await expect(panel.getByRole("link", { name: "로그인" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("the piano-front pier supplies a rod and reveals the caught fish and its Note price", async ({ page }) => {
  const errors = collectErrors(page);
  await openWorld(page, "hall");
  await teleport(page, { x: HALL_FRONT_PIER.x, y: 0.067, z: HALL_FRONT_PIER.z });
  await expect.poll(() => page.evaluate(() => window.__kordi?.pos.z)).toBeCloseTo(HALL_FRONT_PIER.z);
  await walkUntilMoved(page, "ArrowDown", 0.7);
  await page.getByRole("button", { name: /피아노 앞바다 낚시/ }).click();
  const panel = page.getByRole("dialog", { name: "피아노 앞바다 낚시터" });
  await expect(panel.getByText("기본 낚싯대 · 기본 릴")).toBeVisible();
  const target = await aimAtFish(page);
  await page.mouse.click(target.x, target.y);
  await panel.getByText("입질이다! 지금 감으세요!").waitFor();
  await page.keyboard.press("r");
  await expect(panel.getByText(/낚시 성공!/)).toBeVisible();
  await expect(panel.getByText(/어망 · 1마리/)).toBeVisible();
  await panel.getByRole("button", { name: "이곳의 어종" }).click();
  await expect(panel.getByRole("listitem")).toHaveCount(FISH_BY_SITE.front.length);
  await expect(panel.getByRole("img", { name: /입체 모형/ })).toBeVisible();
  await expect(panel.getByText(/마라의 매입가/)).toBeVisible();
  await expect(panel.getByRole("img", { name: /^[0-9]+ 노트$/ })).toBeVisible();
  const turn = panel.getByRole("button", { name: "오른쪽으로 돌려보기" });
  await turn.focus();
  await page.keyboard.press("Enter");
  expect(errors).toEqual([]);
});
