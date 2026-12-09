import { expect, test, type Locator, type Page } from "@playwright/test";
import { jumpUntilUp, openWorld, seedGuest, waitForRegion, walkUntilMoved, where } from "./world";

test("Space jumps immediately after entering the world from the sidebar", async ({ page }) => {
  await page.goto("/piano");
  await page.getByRole("link", { name: "피아노 월드" }).click();
  await waitForRegion(page, "hall");
  await expect(page.getByRole("region", { name: "그랜드 홀" })).toBeFocused();
  await jumpUntilUp(page);
});

/**
 * Clicking an on-screen button (an emote, say) mustn't steal the keyboard:
 * Space still jumps afterwards. (It once didn't: the clicked button kept focus,
 * and Space pressed the button again instead of jumping.)
 */
test("Space still jumps after clicking an on-screen button", async ({ page }) => {
  await seedGuest(page, { dreamFound: true });
  await openWorld(page, "whale");
  await expect(page.getByRole("group", { name: "이동 조이스틱" })).toBeHidden();
  await walkUntilMoved(page, "ArrowRight");
  await page.getByRole("button", { name: "앉기" }).click();
  await jumpUntilUp(page);
});

async function center(element: Locator) {
  const rect = await element.boundingBox();
  if (!rect) throw new Error("Touch control has no hit box");
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}

async function expectStopped(page: Page) {
  // Ground friction allows a little coasting after the thumb is released.
  await page.waitForFunction(async () => {
    const { x, z } = window.__kordi!.pos;
    for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame);
    return Math.hypot(window.__kordi!.pos.x - x, window.__kordi!.pos.z - z) < 0.001;
  }, undefined, { timeout: 10_000 });
}

test.describe("touch joystick", () => {
  test.use({ hasTouch: true, isMobile: true });

  for (const viewport of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
    test(`two thumbs can steer and jump independently at ${viewport.width}×${viewport.height}`, async ({ page, context }) => {
      await page.setViewportSize(viewport);
      await seedGuest(page, { dreamFound: true });
      await openWorld(page, "whale");

      const stick = page.getByRole("group", { name: "이동 조이스틱" });
      const thumb = stick.locator("[data-stick-thumb]");
      const jump = page.getByRole("button", { name: "점프", exact: true });
      await expect(stick).toBeInViewport({ ratio: 1 });
      await expect(jump).toBeInViewport({ ratio: 1 });
      const neutral = await center(thumb);
      const stickWidth = await stick.evaluate((el) => el.getBoundingClientRect().width);
      const rest = { id: 1, ...neutral };
      const diagonal = { id: 1, x: rest.x + stickWidth * 0.35, y: rest.y - stickWidth * 0.18 };
      const right = { id: 2, ...await center(jump) };
      expect(rest.x).toBeLessThan(viewport.width / 4);
      expect(right.x).toBeGreaterThan(viewport.width / 2);

      const cdp = await context.newCDPSession(page);
      const touch = (type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel", touchPoints: typeof rest[]) =>
        cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
      const from = await where(page);
      await touch("touchStart", [rest]);
      await touch("touchMove", [diagonal]);
      await page.waitForFunction(({ x, z }) => window.__kordi!.pos.x - x > 0.4 && z - window.__kordi!.pos.z > 0.12, from);
      const steered = await where(page);
      expect(steered.x - from.x).toBeGreaterThan(1.3 * (from.z - steered.z));
      expect((await center(thumb)).x).toBeGreaterThan(neutral.x + 3);

      await touch("touchStart", [diagonal, right]);
      await page.waitForFunction(({ x, y }) => window.__kordi!.pos.x > x + 0.12 && window.__kordi!.pos.y > y + 0.3, steered);
      // CDP accepts the departing point's ID, leaving the first contact pressed.
      await touch("touchEnd", [right]);
      const afterJump = await where(page);
      await page.waitForFunction((x) => window.__kordi!.pos.x > x + 0.45, afterJump.x);
      await touch("touchEnd", []);
      await expect.poll(() => center(thumb)).toEqual(neutral);
      await expectStopped(page);

      const beforeCancel = await where(page);
      await touch("touchStart", [rest]);
      await touch("touchMove", [diagonal]);
      await page.waitForFunction((x) => window.__kordi!.pos.x > x + 0.3, beforeCancel.x);
      await touch("touchCancel", []);
      await expect.poll(() => center(thumb)).toEqual(neutral);
      await expectStopped(page);
    });
  }
});
