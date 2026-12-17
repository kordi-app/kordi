import { expect, test, type Page } from "@playwright/test";
import { TEETH, TOOTH_TOP } from "../src/widgets/piano-world/engine/music-box";
import { openWorld, seedGuest, waitForRegion, where } from "./world";

async function walkTo(page: Page, axis: "x" | "z", target: number) {
  const sign = (await where(page))[axis] < target ? 1 : -1;
  const key = axis === "x" ? (sign > 0 ? "ArrowRight" : "ArrowLeft") : (sign > 0 ? "ArrowDown" : "ArrowUp");
  await page.keyboard.down(key);
  try {
    await page.waitForFunction(({ axis, target, sign }) => sign * (window.__kordi!.pos[axis] - target) >= -0.12, { axis, target, sign });
  } finally {
    await page.keyboard.up(key);
  }
}

test("walking sideways onto the comb and between its teeth earns the brooch without jumping", async ({ page }) => {
  await seedGuest(page, { musicBoxFound: true });
  await openWorld(page, "musicbox");
  // Walk around the ballerina to the exposed side of the first tooth, on the velvet.
  await walkTo(page, "x", TEETH[0].x - 2);
  await walkTo(page, "z", -4.9);
  expect((await where(page)).y).toBe(0);
  await walkTo(page, "x", TEETH[0].x);
  await expect.poll(async () => (await where(page)).y).toBeCloseTo(TOOTH_TOP);
  const notes = () => page.evaluate(() => window.__kordi!.voices.filter(({ id }) => id === "crystal").map(({ midi }) => midi));
  expect(await notes()).toEqual([TEETH[0].midi]);

  // Cross a wrong tooth and come back to repeat C. Cross D, E and F to reach G.
  // Each repeated note needs a fresh contact. Crossing a wrong note is harmless.
  for (const tooth of [1, 0, 4, 3, 4, 5, 6, 5]) await walkTo(page, "x", TEETH[tooth].x);
  expect(await notes()).toEqual([0, 1, 0, 1, 2, 3, 4, 3, 4, 5, 6, 5].map((i) => TEETH[i].midi));
  const earned = () => page.evaluate(() => localStorage.getItem("kordi:v1:world.musicbox-brooch"));
  expect(await earned()).toBeNull();
  await walkTo(page, "x", TEETH[4].x);
  await expect.poll(earned).toBe("true");
  await expect(page.locator('[data-world-item="musicbox-brooch"]')).toContainText("태엽 브로치");

  await page.reload();
  await waitForRegion(page, "musicbox");
  await expect(page.locator("[data-world-item]")).toHaveCount(0);
  await page.keyboard.press("KeyI");
  const bag = page.getByRole("dialog", { name: "인벤토리" });
  await expect(bag.getByRole("button", { name: /^태엽 브로치/ })).toHaveAttribute("aria-pressed", "true");
});
