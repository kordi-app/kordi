import { expect, test, type Page } from "@playwright/test";
import { collectErrors, jumpUntilUp, openWorld, teleport, waitForRegion, walkUntilMoved, where } from "../e2e/world";
import type { ApiSchema } from "../src/shared/api";

async function joinAsMember(page: Page) {
  await page.goto("/ko/login?next=%2Fko%2Fme");
  await page.getByRole("button", { name: /Google로 계속하기/ }).click();
  await expect(page).toHaveURL(/\/ko\/me$/);
  const account = await page.request.get("/api/backend/users/me");
  await expect(account).toBeOK();
  const { id } = (await account.json()) as ApiSchema<"UserResponse">;

  // The server echoes our own look only after it accepts the one-use ticket.
  expect(id).toEqual(expect.any(Number));
  const world = { id, identified: 0, sockets: 0, welcomes: [] as number[], counts: [] as number[] };
  page.on("websocket", (socket) => {
    if (new URL(socket.url()).pathname !== "/ws/world") return;
    world.sockets++;
    let playerId: string | undefined;
    socket.on("framereceived", ({ payload }) => {
      const packet = JSON.parse(String(payload));
      if (packet.t === "welcome") {
        playerId = packet.id;
        world.welcomes.push(packet.players.length);
      }
      if (packet.t === "online") world.counts.push(packet.n);
      if (packet.t === "look" && playerId && packet.id === playerId) world.identified++;
    });
  });
  await openWorld(page, "hall");
  await expect.poll(() => world.identified).toBe(1);
  return world;
}

test("a second device takes over the same member's single world character", async ({ page, browser, baseURL }) => {
  const mobile = await browser.newContext({
    baseURL, locale: "ko-KR", isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 },
  });
  try {
    const phone = await mobile.newPage();
    const first = await joinAsMember(phone);
    const second = await joinAsMember(page);
    expect(second.id).toBe(first.id);
    expect(second.welcomes).toEqual([1]);
    await expect(page.getByText(/명 접속 중$/)).toHaveText("1명 접속 중", { timeout: 5000 });
    await expect(phone.getByText(/다른 기기/)).toBeVisible();
    await walkUntilMoved(page, "ArrowRight");
    await expect(page.getByText("1명 접속 중", { exact: true })).toBeVisible();
    // Two periodic server counts cover the normal one-second automatic retry.
    await expect.poll(() => second.counts.length).toBeGreaterThanOrEqual(2);
    expect(second.counts.every(count => count === 1)).toBe(true);
    expect(first.sockets).toBe(1);

    // Only an explicit re-entry should take control back.
    await phone.getByRole("button", { name: "여기서 다시 접속" }).click();
    await expect(page.getByText(/다른 기기/)).toBeVisible();
    await expect.poll(() => first.identified).toBe(2);
    expect(first.welcomes).toEqual([1, 1]);
    await expect(phone.getByText(/다른 기기/)).toHaveCount(0);
  } finally {
    await mobile.close();
  }
});

test("the village gate resumes in the meadow after Google login and admits a returning member directly", async ({ page }) => {
  const errors = collectErrors(page);
  const welcomes: string[] = [];
  const meadowPeers: string[] = [];
  page.on("websocket", socket => {
    if (new URL(socket.url()).pathname !== "/ws/world") return;
    socket.on("framereceived", ({ payload }) => {
      const packet = JSON.parse(String(payload));
      if (packet.t === "welcome") {
        welcomes.push(packet.region);
        if (packet.region === "meadow") {
          for (const player of packet.players) if (player.id !== packet.id) meadowPeers.push(player.id);
        }
      }
    });
  });

  await openWorld(page, "yeoul");
  await teleport(page, { x: 4, y: 1.2, z: -14.5 });
  await expect.poll(async () => (await where(page)).z).toBeCloseTo(-14.5);
  await page.keyboard.down("ArrowUp");
  const prompt = page.getByRole("dialog", { name: "로그인이 필요합니다" });
  await expect(prompt).toBeVisible();
  await page.keyboard.up("ArrowUp");
  const model = page.waitForResponse(r => r.url().endsWith("/world/models/meadow.glb"));
  await prompt.getByRole("button", { name: "Google로 로그인" }).click();
  await expect(page).toHaveURL(/\/ko\?region=meadow/);
  expect((await model).ok()).toBe(true);
  await waitForRegion(page, "meadow");
  await expect.poll(() => welcomes).toContain("meadow");
  await expect(page.getByText(/명 접속 중$/)).toHaveCount(0);
  const entrance = await where(page);
  expect(entrance.z).toBeCloseTo(29.25);
  expect(entrance.y).toBeCloseTo(5.97);

  // A position below the return hill used to get ejected past the south boundary.
  await teleport(page, { x: 0, y: 6, z: 32.5 });
  await expect.poll(async () => (await where(page)).z).toBeCloseTo(32.5);
  await expect.poll(async () => (await where(page)).y).toBeGreaterThan(6.6);

  await page.keyboard.down("ArrowDown");
  await waitForRegion(page, "yeoul");
  await page.keyboard.up("ArrowDown");
  const village = await where(page);
  expect(village.x).toBeCloseTo(4);
  // The held down key can move the player a few frames before Playwright releases it.
  expect(Math.abs(village.z - (-14.5))).toBeLessThan(1);
  await expect.poll(() => welcomes.at(-1)).toBe("yeoul");
  await expect(page.getByText(/명 접속 중$/)).toBeVisible();

  await page.keyboard.down("ArrowUp");
  await waitForRegion(page, "meadow");
  await page.keyboard.up("ArrowUp");
  await expect(prompt).toHaveCount(0);
  await expect.poll(() => welcomes.at(-1)).toBe("meadow");
  await expect(page.getByText(/명 접속 중$/)).toHaveCount(0);
  expect(meadowPeers).toEqual([]);
  expect(errors).toEqual([]);
});

test("a pasture link resumes after login and both field gates lead to safe arrivals", async ({ page }, testInfo) => {
  const errors = collectErrors(page);
  const rooms: string[] = [];
  page.on("websocket", socket => {
    if (new URL(socket.url()).pathname !== "/ws/world") return;
    socket.on("framereceived", ({ payload }) => {
      const packet = JSON.parse(String(payload));
      if (packet.t === "welcome") rooms.push(packet.region);
    });
  });
  const assets = new Set<string>();
  page.on("response", response => {
    if (response.ok()) assets.add(new URL(response.url()).pathname);
  });
  await page.goto("/ko?region=pasture&quality=minimal");
  const prompt = page.getByRole("dialog", { name: "로그인이 필요합니다" });
  await expect(prompt.getByText("노을방울 목장")).toBeVisible();
  await prompt.getByRole("button", { name: "Google로 로그인" }).click();
  await page.waitForURL(/\/ko\?region=pasture/);
  await waitForRegion(page, "pasture");
  await expect.poll(() => rooms.at(-1)).toBe("pasture");
  await expect(page.getByText(/명 접속 중$/)).toHaveCount(0);
  const entrance = await where(page);
  expect(entrance.z).toBeCloseTo(20);
  expect(entrance.y).toBeCloseTo(3.5);
  const fp = page.getByRole("meter", { name: "FP" });
  await expect(fp).toBeVisible();
  expect(assets.has("/world/models/pasture.glb")).toBe(true);
  expect(assets.has("/world/models/bell-lamb.glb")).toBe(true);
  await page.keyboard.press("KeyK");
  await expect(fp).toHaveAttribute("value", "28");

  await page.keyboard.down("ArrowDown");
  await waitForRegion(page, "meadow");
  await page.keyboard.up("ArrowDown");
  await expect.poll(() => rooms.at(-1)).toBe("meadow");
  await expect(fp).toBeVisible();
  expect(Number(await fp.getAttribute("value"))).toBeLessThan(40);
  const north = await where(page);
  expect(north.x).toBeCloseTo(3);
  expect(Math.abs(north.z + 27)).toBeLessThan(1.5);

  await page.keyboard.down("ArrowUp");
  await waitForRegion(page, "pasture");
  await page.keyboard.up("ArrowUp");
  await expect.poll(() => rooms.at(-1)).toBe("pasture");
  await expect(fp).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("pasture.png") });
  await expect(prompt).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("running jumps follow the slope from the village and meadow entrances", async ({ page }) => {
  await joinAsMember(page);
  for (const region of ["yeoul", "meadow"]) {
    await openWorld(page, region);
    const from = await where(page);
    await page.keyboard.down("ShiftLeft");
    await page.keyboard.down("ArrowUp");
    try {
      await page.waitForFunction(z => window.__kordi!.pos.z < z - 1.6, from.z);
      await page.keyboard.down("Space");
      await page.waitForFunction(() => window.__kordi!.airborne);
      const trace = await page.evaluate(async () => {
        const world = window.__kordi!;
        const start = world.walkView!.height;
        let previous = start, biggestStep = 0;
        while (world.airborne) {
          await new Promise(requestAnimationFrame);
          const height = world.walkView!.height;
          biggestStep = Math.max(biggestStep, Math.abs(height - previous));
          previous = height;
        }
        return { descent: start - previous, biggestStep };
      });
      expect(trace.descent, region).toBeGreaterThan(0.5);
      expect(trace.biggestStep, region).toBeLessThan(0.22);
    } finally {
      await page.keyboard.up("Space");
      await page.keyboard.up("ArrowUp");
      await page.keyboard.up("ShiftLeft");
    }
  }
});

test("meadow gestures yield to jumps and attacks and stay clear of the health bars", async ({ page }) => {
  await joinAsMember(page);
  await page.setViewportSize({ width: 960, height: 480 });
  await openWorld(page, "meadow");
  const sit = page.getByRole("button", { name: "앉기" });
  const hp = page.getByRole("meter", { name: "HP" });
  await expect(hp).toBeVisible();
  const emote = await sit.boundingBox();
  expect(emote!.y + emote!.height).toBeLessThan((await hp.boundingBox())!.y);
  for (const action of ["jump", "KeyK", "KeyJ"]) {
    await page.keyboard.press("Digit8");
    await expect(sit).toHaveAttribute("aria-pressed", "true");
    if (action === "jump") {
      await jumpUntilUp(page);
      await page.waitForFunction(() => !window.__kordi!.airborne);
    } else {
      await page.keyboard.press(action);
    }
    await expect(sit).toHaveAttribute("aria-pressed", "false");
    if (action === "KeyK") {
      const skill = page.locator("[data-action=chord]");
      const fp = page.getByRole("meter", { name: "FP" });
      await expect(fp).toHaveAttribute("value", "28");
      await expect(skill).toBeEnabled();
      await page.keyboard.press("KeyK");
      await expect(fp).toHaveAttribute("value", "16");
      await expect(skill).toBeEnabled();
      await page.keyboard.press("KeyK");
      await expect(fp).toHaveAttribute("value", "4");
      await expect(skill).toBeDisabled();
      await expect(skill).toBeEnabled();
    }
  }
});

test("a meadow dodge pauses with combat while the equipment window is open", async ({ page }) => {
  await joinAsMember(page);
  await openWorld(page, "meadow");
  await expect(page.getByRole("meter", { name: "HP" })).toBeVisible();
  const ground = (await where(page)).y;
  await page.keyboard.down("Space");
  try {
    await page.waitForFunction(y => window.__kordi!.pos.y > y + .4, ground);
    await page.keyboard.press("KeyU");
    await expect(page.getByRole("dialog", { name: "장비창" })).toBeVisible();
  } finally {
    await page.keyboard.up("Space");
  }
  const paused = await where(page);
  expect(paused.y).toBeGreaterThan(ground + .4);
  await page.evaluate(async () => {
    for (let frame = 0; frame < 12; frame++) await new Promise(requestAnimationFrame);
  });
  expect(await where(page)).toEqual(paused);
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !window.__kordi!.airborne);
  expect((await where(page)).y).toBeCloseTo(ground);
});
