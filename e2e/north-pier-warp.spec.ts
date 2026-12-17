import { expect, test, type Page } from "@playwright/test";
import { HALL_PIER } from "../src/widgets/piano-world/engine/hall-pier";
import { WARP_STONES, warpArrival } from "../src/widgets/piano-world/engine/island";
import { openWorld, teleport, where } from "./world";

const north = WARP_STONES.find(stone => stone.id === "tower")!;
const plaza = WARP_STONES.find(stone => stone.id === "plaza")!;

async function walkTo(page: Page, key: string, reached: (pos: { x: number; z: number }) => boolean) {
  await page.keyboard.down(key);
  try { await expect.poll(async () => reached(await where(page)), { intervals: [40] }).toBe(true); }
  finally { await page.keyboard.up(key); }
}

test("discover the north pier on foot, warp back from the plaza, and reach the fishing deck", async ({ page }) => {
  await openWorld(page, "hall");
  await teleport(page, { x: north.x, y: 0, z: north.z + 5 });
  await expect.poll(async () => (await where(page)).x).toBeCloseTo(north.x);
  await walkTo(page, "ArrowUp", pos => pos.z < north.z + 2.2);
  const prompt = page.getByRole("button", { name: /워프석으로 이동/ });
  const panel = page.getByRole("dialog", { name: "워프석" });
  await prompt.click();
  await expect(panel.getByRole("button", { name: /북쪽 부두/ })).toHaveAttribute("aria-current", "location");
  await panel.getByRole("button", { name: "건반 광장" }).click();
  await expect.poll(async () => (await where(page)).x).toBeCloseTo(plaza.x);
  await prompt.click();
  await panel.getByRole("button", { name: "북쪽 부두" }).click();
  await expect.poll(async () => (await where(page)).z).toBeCloseTo(warpArrival(north).z);
  await walkTo(page, "ArrowLeft", pos => pos.x <= HALL_PIER.x + .1);
  await walkTo(page, "ArrowUp", pos => pos.z <= HALL_PIER.z);
  await expect(page.getByRole("button", { name: /그랜드홀 바다낚시/ })).toBeVisible();
});

test("saved tower discoveries open the pier and retired stones stay off the menu", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("kordi:v1:world.warp-stones", JSON.stringify(["tower", "pipes"])));
  await openWorld(page, "hall");
  await teleport(page, { ...warpArrival(plaza), y: 0 });
  await page.getByRole("button", { name: /워프석으로 이동/ }).click();
  const panel = page.getByRole("dialog", { name: "워프석" });
  await expect(panel.getByRole("listitem")).toHaveCount(4);
  await expect(panel.getByText("발견 2 / 4")).toBeVisible();
  await expect(panel.getByRole("button", { name: /건반 광장.*지금 여기/ })).toBeDisabled();
  const locked = panel.getByRole("button", { name: "아직 찾지 못했어요" });
  await expect(locked).toHaveCount(2);
  for (const button of await locked.all()) await expect(button).toBeDisabled();
  await expect(panel.getByText(/드럼 계곡|하프 폭포|파이프 숲/)).toHaveCount(0);
  await expect(panel.getByRole("button", { name: "북쪽 부두" })).toBeEnabled();
  await expect(panel.getByRole("button", { name: "닫기" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(panel.getByRole("button", { name: "북쪽 부두" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await page.keyboard.press("e");
  await expect(panel).toBeVisible();
  await panel.getByRole("button", { name: "닫기" }).click();
  await expect(panel).toBeHidden();
});
