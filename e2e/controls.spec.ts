import { expect, test, type Locator, type Page } from "@playwright/test";
import { openPier } from "./fishing-fixtures";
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

      await expect(page.locator("[data-app-header]")).toBeHidden();
      await expect(page.locator("[data-world-shortcuts]")).toBeHidden();
      await expect.poll(() => page.locator("canvas").first().boundingBox()).toEqual({ x: 0, y: 0, ...viewport });
      await expect(page.getByRole("button", { name: "메뉴", exact: true })).toBeInViewport({ ratio: 1 });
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

      // A second thumb can orbit the camera while screen-right remains held on the stick.
      const forward = { ...rest, x: rest.x + stickWidth * 0.3 };
      const view = { id: 2, x: viewport.width * 0.4, y: viewport.height * 0.55 };
      const rotated = { ...view, x: view.x + viewport.width * 0.25 };
      const beforeOrbit = await where(page);
      await touch("touchStart", [rest]);
      await touch("touchMove", [forward]);
      await touch("touchStart", [forward, view]);
      await touch("touchMove", [forward, rotated]);
      await page.waitForFunction(z => window.__kordi!.pos.z > z + 0.5, beforeOrbit.z);
      await touch("touchEnd", []);
      await expectStopped(page);
    });
  }

  test("aim and cast with two thumbs, then put the rod away and use the world menu", async ({ page, context }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await openWorld(page, "hall");
    await expect(page.getByText("작은별", { exact: true })).toBeHidden();
    await expect(page.getByText("그랜드 홀", { exact: true })).toBeHidden();
    await openPier(page, false);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const stick = page.getByRole("group", { name: "낚싯대 조이스틱" });
    const cast = page.getByRole("button", { name: "낚싯줄 던지기" });
    await expect(stick).toBeInViewport({ ratio: 1 });
    await expect(cast).toBeInViewport({ ratio: 1 });
    const tools = page.getByRole("button", { name: "낚시 도구와 도감" });
    await tools.tap();
    await expect(page.getByRole("combobox")).toBeVisible();
    await page.getByRole("button", { name: "이곳의 어종" }).tap();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await tools.tap();
    await expect(cast).toBeEnabled();
    await expectStopped(page);
    const from = await where(page);
    const menu = page.getByRole("button", { name: "메뉴", exact: true });
    await menu.tap();
    const drawer = page.getByRole("dialog");
    await expect(drawer).toBeVisible();
    await page.keyboard.press("r");
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(cast).toBeEnabled();

    const cdp = await context.newCDPSession(page);
    const rest = { id: 1, ...await center(stick) };
    const pushed = { ...rest, y: rest.y - 18 };
    const casting = { id: 2, ...await center(cast) };
    const first = await page.evaluate(() => window.__kordi?.fishingView?.landing);
    expect(first).toBeTruthy();
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [rest] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [pushed] });
    await page.waitForFunction(original => {
      const next = window.__kordi?.fishingView?.landing;
      return original && next && Math.hypot(next.x - original.x, next.z - original.z) > 0.1;
    }, first);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [pushed, casting] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [casting] });
    await expect(page.getByRole("button", { name: "줄 감기" })).toBeVisible();
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    expect(await where(page)).toEqual(from);
    await page.getByRole("button", { name: "줄 감기" }).tap();
    await page.getByRole("button", { name: "낚싯대 내려놓기" }).tap();
    const walk = page.getByRole("group", { name: "이동 조이스틱" });
    const start = { id: 1, ...await center(walk) };
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [start] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ ...start, x: start.x + 20 }] });
    await page.waitForFunction(x => window.__kordi!.pos.x > x + 0.1, from.x);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });

    await menu.tap();
    await drawer.getByRole("link", { name: "자유 연주" }).tap();
    await expect(page).toHaveURL(/\/piano$/);
    await expect(drawer).toBeHidden();
  });
});
