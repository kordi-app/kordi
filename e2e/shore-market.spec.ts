import { expect, test } from "@playwright/test";
import { HALL_PIER } from "../src/widgets/piano-world/engine/hall-pier";
import { NEON_STOPS } from "../src/widgets/piano-world/engine/neon-stops";
import { collectErrors, openWorld, teleport, waitForRegion } from "./world";

test("the Grand Hall sea catch reaches the Neon fishmonger through the portal", async ({ page }) => {
  const errors = collectErrors(page);
  await openWorld(page, "hall");
  await teleport(page, { x: HALL_PIER.x, y: 0.067, z: HALL_PIER.z });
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
