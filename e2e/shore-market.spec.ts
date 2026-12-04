import { expect, test } from "@playwright/test";
import { HALL_PIER, HALL_FRONT_PIER } from "../src/widgets/piano-world/engine/hall-pier";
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
  await panel.getByRole("button", { name: "낚싯줄 던지기" }).click();
  await expect(panel.getByText("입질이다! 지금 감으세요!")).toBeVisible();
  await panel.getByRole("button", { name: "줄 감기" }).click();
  await expect(panel.getByText(/낚시 성공!/)).toBeVisible();
  await panel.getByRole("button", { name: "닫기" }).click();

  await teleport(page, { x: -22, y: 0, z: 8 });
  await waitForRegion(page, "neon");
  const stall = NEON_STOPS.neonFishmonger;
  await teleport(page, { x: stall.x, y: 0, z: stall.z });
  await page.getByRole("button", { name: /어시장 상인과 거래/ }).click();
  await panel.getByRole("button", { name: /어망 비우고/ }).click();
  await expect(panel.getByText(/생선을 팔아 항구 주화/)).toBeVisible();
  await expect(panel.getByRole("button", { name: "어망이 비었어요" })).toBeDisabled();
  expect(errors).toEqual([]);
});

test("the piano-front pier supplies a rod and shows ten local 3D species", async ({ page }) => {
  const errors = collectErrors(page);
  await openWorld(page, "hall");
  await teleport(page, { x: HALL_FRONT_PIER.x, y: 0.067, z: HALL_FRONT_PIER.z });
  await expect.poll(() => page.evaluate(() => window.__kordi?.pos.z)).toBeCloseTo(HALL_FRONT_PIER.z);
  await walkUntilMoved(page, "ArrowDown", 0.7);
  await page.getByRole("button", { name: /피아노 앞바다 낚시/ }).click();
  const panel = page.getByRole("dialog", { name: "피아노 앞바다 낚시터" });
  await expect(panel.getByText("기본 낚싯대 · 기본 릴")).toBeVisible();
  await panel.getByRole("button", { name: "이곳의 어종" }).click();
  await expect(panel.getByRole("listitem")).toHaveCount(10);
  await expect(panel.getByRole("button", { name: "은빛 빙어" })).toHaveCount(0);
  await panel.getByRole("button", { name: "점박이 가오리" }).click();
  await expect(panel.getByRole("img", { name: "점박이 가오리 입체 모형" })).toBeVisible();
  await expect(panel.getByText("입질 확률 2.9%")).toBeVisible();
  const turn = panel.getByRole("button", { name: "오른쪽으로 돌려보기" });
  await turn.focus();
  await page.keyboard.press("Enter");
  await panel.getByRole("button", { name: "낚시로 돌아가기" }).click();
  await panel.getByRole("button", { name: "낚싯줄 던지기" }).click();
  await expect(panel.getByText("입질이다! 지금 감으세요!")).toBeVisible();
  await panel.getByRole("button", { name: "줄 감기" }).click();
  await expect(panel.getByText(/낚시 성공!/)).toBeVisible();
  await expect(panel.getByText(/어망 · 1마리/)).toBeVisible();
  expect(errors).toEqual([]);
});
