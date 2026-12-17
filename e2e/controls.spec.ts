import { expect, test, type CDPSession, type Locator, type Page } from "@playwright/test";
import { openPier } from "./fishing-fixtures";
import { HALL_FRONT_PIER } from "../src/widgets/piano-world/engine/hall-pier";
import { teleport, jumpUntilUp, openWorld, seedGuest, waitForRegion, walkUntilMoved, where } from "./world";

test("Space jumps immediately after entering the world from the sidebar", async ({ page }) => {
  await page.goto("/piano");
  await page.getByRole("link", { name: "피아노 월드" }).click();
  await waitForRegion(page, "hall");
  await expect(page.getByRole("region", { name: "그랜드 홀" })).toBeFocused();
  await jumpUntilUp(page);
});

test("the hall waits for the scene before showing the HUD and starts without a song prompt", async ({ page }) => {
  // A warm GPU can finish drawing before the first assertion runs.
  await page.addInitScript(() => {
    const observer = new MutationObserver(() => {
      const loading = document.querySelector('section[aria-busy="true"]');
      if (!loading) return;
      performance.mark("hall-loading", { detail: !!loading.querySelector("[data-hud-motion]") });
      observer.disconnect();
    });
    observer.observe(document, { childList: true, subtree: true });
  });
  await openWorld(page, "hall");
  const hall = page.getByRole("region", { name: "그랜드 홀", exact: true });
  await expect(hall).toHaveAttribute("aria-busy", "false");
  const hudDuringLoad = await page.evaluate(() => performance.getEntriesByName("hall-loading").map(mark => (mark as PerformanceMark).detail));
  expect(hudDuringLoad).toEqual([false]);
  await expect(hall.locator("[data-world-status]")).toBeVisible();
  await expect(hall.getByText("작은별", { exact: true })).toHaveCount(0);
  await expect(hall.getByRole("progressbar")).toHaveCount(0);
});

test("the first gesture switches the sound prompt in place while piano samples load", async ({ page }) => {
  let release!: () => void;
  const samples = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/audio/piano/**", async (route) => {
    await samples;
    await route.continue();
  });
  const status = page.locator("[data-world-status]");
  const prompt = status.getByText("키를 누르면 소리가 켜져요", { exact: true });
  const loading = status.getByText("피아노 소리 불러오는 중…", { exact: true });
  const on = status.getByText("소리 켜짐", { exact: true });
  await openWorld(page, "hall");
  await expect(prompt).toBeVisible();
  await expect(loading).toBeHidden();
  await expect(on).toBeHidden();
  const bounds = await status.boundingBox();
  try {
    await page.mouse.click(610, 320);
    await expect(loading).toBeVisible();
    await expect(prompt).toBeHidden();
    await expect(on).toBeHidden();
    expect(await status.boundingBox()).toEqual(bounds);
  } finally {
    release();
  }
  await expect(on).toBeVisible();
  await expect(prompt).toBeHidden();
  await expect(loading).toBeHidden();
  expect(await status.boundingBox()).toEqual(bounds);
});

test("the hall label and emotes share the right edge and react to shortcuts", async ({ page }) => {
  await openWorld(page, "hall");
  const world = page.getByRole("region", { name: "그랜드 홀", exact: true });
  const region = world.getByText("그랜드 홀", { exact: true });
  const clap = page.getByRole("button", { name: "박수", exact: true });
  await expect(region).toBeInViewport();
  const label = await center(region);
  const button = await center(clap);
  expect(label.x).toBeGreaterThan((await center(world)).x);
  expect(label.y).toBeLessThan(button.y);
  for (const [i, name] of ["손 흔들기", "박수", "춤", "앉기"].entries()) {
    const button = page.getByRole("button", { name, exact: true });
    await expect(button).toHaveAttribute("aria-keyshortcuts", String(i + 5));
    await page.keyboard.press("Digit" + (i + 1));
    await expect(button).toHaveAttribute("aria-pressed", "false");
  }
  await page.keyboard.press("Digit6");
  await expect(clap).toHaveAttribute("aria-pressed", "true");
  await clap.click();
  await expect(clap).toHaveAttribute("aria-pressed", "false");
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

test("walking dims the region, channel, audio, emotes and shortcuts together until hover, focus or rest", async ({ page }) => {
  await seedGuest(page, { dreamFound: true });
  await openWorld(page, "whale");
  const group = page.locator("[data-hud-motion]");
  const bar = group.locator("[data-inventory-shortcuts]");
  const status = group.locator("[data-world-status]");
  const emotes = group.locator(":scope > div").filter({ has: page.getByRole("button", { name: "박수", exact: true }) });
  const label = group.locator(":scope > div").filter({ hasText: "달고래의 바다" });
  const menu = bar.getByRole("button", { name: "월드 메뉴" });
  const groups = [bar, emotes, label, status];
  const opacity = (value: string) => Promise.all(groups.map(el => expect(el).toHaveCSS("opacity", value)));
  await opacity("1");
  // Keep the scene visible between the labels, even when the HUD is fully shown.
  for (const group of groups) {
    expect(await group.evaluate(el => getComputedStyle(el, "::before").backgroundImage)).toBe("none");
  }
  await page.keyboard.down("ArrowRight");
  try {
    await opacity("0.2");
    await expect(page.getByRole("progressbar")).toHaveCSS("opacity", "1");
    await status.locator(":scope > div").first().hover();
    await opacity("1");
    await page.mouse.move(0, 0);
    await opacity("0.2");
    await menu.hover();
    await opacity("1");
    await label.getByText("달고래의 바다", { exact: true }).hover();
    await opacity("1");
    await page.mouse.move(0, 0);
    await opacity("0.2");
    await emotes.getByRole("button", { name: "박수", exact: true }).focus();
    await opacity("1");
    await page.getByRole("region", { name: "달고래의 바다", exact: true }).focus();
    await opacity("0.2");
  } finally {
    await page.keyboard.up("ArrowRight");
  }
  await opacity("1");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.keyboard.down("ArrowLeft");
  try {
    await expect(group).toHaveAttribute("data-hud-motion", "moving");
    await expect(bar).toHaveCSS("transition-duration", "0s");
    await opacity("1");
  } finally {
    await page.keyboard.up("ArrowLeft");
  }
});

async function center(element: Locator) {
  const rect = await element.boundingBox();
  if (!rect) throw new Error("Touch control has no hit box");
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}

async function tapWithSecondThumb(cdp: CDPSession, stick: Locator, button: Locator, slideOutside = false) {
  const held = { id: 1, ...await center(stick) };
  const tap = { id: 2, ...await center(button) };
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [held] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [held, tap] });
  const release = slideOutside ? { ...tap, x: tap.x - 110, y: tap.y + 75 } : tap;
  if (slideOutside) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [held, release] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [release] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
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

  test("help opens on touch controls clear of the joystick", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openWorld(page, "hall");
    const stick = page.getByRole("group", { name: "이동 조이스틱" });
    await page.getByRole("button", { name: "월드 메뉴", exact: true }).tap();
    const help = page.getByRole("button", { name: "도움말", exact: true });
    const button = (await help.boundingBox())!;
    expect(button.y + button.height).toBeLessThanOrEqual((await stick.boundingBox())!.y);
    await help.tap();
    const dialog = page.getByRole("dialog", { name: "도움말" });
    await expect(dialog.getByRole("tabpanel", { name: "터치" }).getByText("달리기")).toBeVisible();
    await expect(stick).toHaveCount(0);
    await dialog.getByRole("button", { name: "닫기" }).tap();
    await expect(stick).toBeVisible();
  });

  test("a second thumb can open a dimmed shortcut while steering", async ({ page, context }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seedGuest(page, { dreamFound: true });
    await openWorld(page, "whale");
    const cdp = await context.newCDPSession(page);
    const bar = page.locator("[data-inventory-shortcuts]");
    const stick = await center(page.getByRole("group", { name: "이동 조이스틱" }));
    const start = { id: 1, ...stick };
    const held = { ...start, x: start.x + 24 };
    const tap = { id: 2, ...await center(bar.getByRole("button", { name: "월드 메뉴" })) };
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [start] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [held] });
    await expect(bar).toHaveCSS("opacity", "0.2");
    await expect(page.getByRole("group", { name: "이동 조이스틱" })).toHaveCSS("opacity", "1");
    await expect(page.getByRole("button", { name: "점프", exact: true })).toHaveCSS("opacity", "1");
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [held, tap] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [tap] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await bar.getByRole("button", { name: "도감" }).tap();
    const guide = page.getByRole("dialog", { name: "도감" });
    await guide.getByRole("button", { name: "닫기" }).tap();
    await expect(guide).toBeHidden();
    await expect(bar).toHaveCSS("opacity", "1");
    await expectStopped(page);
  });

  test("the second thumb activates world buttons and can cancel a menu tap", async ({ page, context }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openWorld(page, "neon");
    const cdp = await context.newCDPSession(page);
    const stick = page.getByRole("group", { name: "이동 조이스틱" });
    const sit = page.getByRole("button", { name: "앉기" });
    const menu = page.getByRole("button", { name: "메뉴", exact: true });
    const dialog = page.getByRole("dialog");
    await tapWithSecondThumb(cdp, stick, sit);
    await expect(sit).toHaveAttribute("aria-pressed", "true");
    await tapWithSecondThumb(cdp, stick, page.getByRole("button", { name: "월드 메뉴", exact: true }));
    await tapWithSecondThumb(cdp, stick, page.getByRole("button", { name: "인벤토리", exact: true }));
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "닫기", exact: true }).tap();
    await expect(dialog).toBeHidden();
    await tapWithSecondThumb(cdp, stick, menu, true);
    await expect(menu).toHaveAttribute("aria-expanded", "false");
    await tapWithSecondThumb(cdp, stick, menu);
    await expect(dialog).toBeVisible();
  });

  test("the fishing rod appears beside jump and a light hold keeps a steady aim", async ({ page, context }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openWorld(page, "hall");
    await teleport(page, { x: HALL_FRONT_PIER.x, y: .067, z: HALL_FRONT_PIER.z });
    await walkUntilMoved(page, "ArrowDown", .7);
    const rod = page.getByRole("button", { name: /피아노 앞바다 낚시/ });
    const jump = page.getByRole("button", { name: "점프", exact: true });
    await expect(rod).toBeVisible();
    await page.getByRole("button", { name: "월드 메뉴", exact: true }).tap();
    const guide = page.getByRole("button", { name: "도감", exact: true });
    const [guideBox, jumpBox] = await Promise.all([guide.boundingBox(), jump.boundingBox()]);
    expect(guideBox!.y + guideBox!.height).toBeLessThan(jumpBox!.y);
    await guide.tap();
    await page.getByRole("dialog", { name: "도감" }).getByRole("button", { name: "닫기" }).tap();
    await expect(jump).toBeVisible();
    const a = await center(rod), b = await center(jump);
    expect(Math.abs(a.y - b.y)).toBeLessThan(2);
    expect(b.x - a.x).toBeGreaterThan(60);
    expect(b.x - a.x).toBeLessThan(90);
    await rod.tap();
    const stick = page.getByRole("group", { name: "낚싯대 조이스틱" });
    await expect(stick).toBeVisible();
    const cdp = await context.newCDPSession(page);
    const rest = { id: 1, ...await center(stick) };
    const landing = () => page.evaluate(() => window.__kordi!.fishingView!.landing!);
    // The DOM stick mounts before the first 3D frame publishes its target.
    await expect.poll(() => page.evaluate(() => window.__kordi?.fishingView?.landing)).toMatchObject({
      x: expect.any(Number), z: expect.any(Number),
    });
    const start = await landing();
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [rest] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ ...rest, y: rest.y - 12 }] });
    await page.waitForTimeout(1000);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    const end = await landing();
    const distance = Math.hypot(end.x - start.x, end.z - start.z);
    expect(distance).toBeGreaterThan(.12);
    expect(distance).toBeLessThan(1.2);
    await page.waitForTimeout(250);
    expect(await landing()).toEqual(end);
  });

  test("stowing a line on touch returns to fresh aim at the front pier", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openWorld(page, "hall");
    await openPier(page, false);
    const cast = page.getByRole("button", { name: "낚싯줄 던지기" });
    await cast.tap();
    await expect(page.getByRole("button", { name: "줄 감기" })).toBeEnabled();
    await page.getByRole("button", { name: "낚싯대 내려놓기" }).tap();
    await page.getByRole("button", { name: /피아노 앞바다 낚시/ }).tap();
    await expect(cast).toBeEnabled();
    await expect(page.getByRole("group", { name: "낚싯대 조이스틱" })).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.__kordi?.fishingView?.landing)).toBeTruthy();
  });

  test("fishing tools preserve invalid aim until the stick moves back over water", async ({ page, context }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openWorld(page, "hall");
    await openPier(page, false);
    const cdp = await context.newCDPSession(page);
    const stick = page.getByRole("group", { name: "낚싯대 조이스틱" });
    const tools = page.getByRole("button", { name: "낚시 도구와 도감" });
    const status = page.locator("[data-fishing-controls]").getByRole("status");
    const start = { id: 1, ...await center(stick) };
    async function steerUntil(dx: number, valid: boolean) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [start] });
      try {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ ...start, x: start.x + dx }] });
        await expect.poll(() => page.evaluate(() => Boolean(window.__kordi?.fishingView?.landing))).toBe(valid);
      } finally {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      }
    }
    await steerUntil(25, false);
    await expect(status).toHaveText(/던질 수 없어요/);
    await tools.tap();
    await tools.tap();
    await expect(status).toHaveText(/던질 수 없어요/);
    await page.getByRole("button", { name: "낚싯줄 던지기" }).tap();
    await expect(page.getByRole("button", { name: "줄 감기" })).toBeHidden();
    await steerUntil(-25, true);
    await expect(status).not.toHaveText(/던질 수 없어요/);
    await page.getByRole("button", { name: "낚싯줄 던지기" }).tap();
    await expect(page.getByRole("button", { name: "줄 감기" })).toBeVisible();
  });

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
    const cdp = await context.newCDPSession(page);
    await tapWithSecondThumb(cdp, stick, tools);
    await expect(page.getByRole("combobox")).toBeVisible();
    await page.getByRole("button", { name: "이곳의 어종" }).tap();
    const back = page.getByRole("button", { name: "낚시로 돌아가기" });
    await expect(back).toBeInViewport({ ratio: 1 });
    await page.getByRole("button", { name: "미발견 27번" }).scrollIntoViewIfNeeded();
    await expect(back).toBeInViewport({ ratio: 1 });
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
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    const selected = await page.evaluate(() => window.__kordi!.fishingView!.landing);
    expect(selected).toBeTruthy();
    await tapWithSecondThumb(cdp, stick, tools);
    await expect(tools).toHaveAttribute("aria-expanded", "true");
    await tools.tap();
    const landing = () => page.evaluate(() => window.__kordi!.fishingView!.landing);
    await expect.poll(landing).toEqual(selected);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [rest] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [rest, casting] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [casting] });
    await expect(page.getByRole("button", { name: "줄 감기" })).toBeVisible();
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    const afterCast = await where(page);
    expect(afterCast.region).toBe(from.region);
    // Pier contact can differ by one floating-point rounding step while stationary.
    expect(Math.hypot(afterCast.x - from.x, afterCast.y - from.y, afterCast.z - from.z)).toBeLessThan(1e-9);
    await expect.poll(() => page.evaluate(() => window.__kordi!.fishingView?.target)).toEqual(selected);
    await page.getByRole("button", { name: "줄 감기" }).tap();
    await tapWithSecondThumb(cdp, stick, page.getByRole("button", { name: "낚싯대 내려놓기" }));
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
