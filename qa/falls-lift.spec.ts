import { expect, test, type Page } from "@playwright/test";
import { LIFT, SUMMIT } from "../src/widgets/piano-world/engine/falls-trail";
import { openWorld, teleport, where } from "../e2e/world";

const lift = (page: Page) => page.evaluate(() => window.__kordi!.lift);

test("the channel keeps its lift when one rider jumps off and disconnects", async ({ page, browser }) => {
  const peer = await browser.newPage();
  const rides = new Set<number>();
  peer.on("websocket", (socket) => {
    if (!socket.url().includes("/ws/world")) return;
    socket.on("framereceived", ({ payload }) => {
      const packet = JSON.parse(payload.toString());
      if (packet.t === "moves") for (const p of packet.ps) if (p.ride) rides.add(p.ride);
    });
  });
  try {
    await Promise.all([openWorld(page, "hall"), openWorld(peer, "hall")]);
    for (const p of [page, peer]) await expect.poll(async () => (await lift(p))?.shared).toBe(true);
    const from = (await lift(page))!.y;
    const to = from === SUMMIT ? LIFT.low : SUMMIT;
    // A passenger can stand outside the start button but inside the platform.
    await teleport(peer, { x: LIFT.x + 1.32, y: from, z: LIFT.z });
    await expect.poll(async () => (await where(peer)).y).toBeCloseTo(from);
    await teleport(page, { x: LIFT.x, y: from, z: LIFT.z });
    await page.waitForFunction((y) => Math.abs(window.__kordi!.lift!.y - y) > 1, from);
    const trip = (await lift(page))!.startedAt;
    await expect.poll(async () => (await lift(peer))?.startedAt).toBe(trip);
    await page.keyboard.down("ArrowDown");
    await page.keyboard.press("Space");
    await page.waitForFunction(() => window.__kordi!.airborne);
    await page.waitForFunction((z) => window.__kordi!.pos.z > z + 2, LIFT.z);
    expect((await lift(page))!.y).toBeGreaterThan(LIFT.low);
    expect((await lift(page))!.y).toBeLessThan(SUMMIT);
    await page.close();
    expect(rides.has(trip)).toBe(true);
    await expect.poll(async () => (await where(peer)).y).toBeCloseTo(to);
    expect(await lift(peer)).toMatchObject({ y: to, shared: true, startedAt: trip });
    await openWorld(peer, "hall");
    await expect.poll(() => lift(peer)).toMatchObject({ y: to, shared: true, startedAt: trip });
    // A fresh session can take the same car back without a personal unlock.
    await teleport(peer, { x: LIFT.x, y: to, z: LIFT.z });
    await expect.poll(async () => (await lift(peer))!.startedAt).toBeGreaterThan(trip);
    await peer.waitForFunction((y) => Math.abs(window.__kordi!.lift!.y - y) > 1, to);
    const returning = (await lift(peer))!;
    await peer.keyboard.press("Space");
    await peer.waitForFunction(() => window.__kordi!.airborne);
    const jumping = (await lift(peer))!;
    expect(jumping.startedAt).toBe(returning.startedAt);
    expect(jumping.y).toBeGreaterThan(LIFT.low);
    expect(jumping.y).toBeLessThan(SUMMIT);
    expect((jumping.y - returning.y) * Math.sign(from - to)).toBeGreaterThanOrEqual(0);
    await expect.poll(async () => (await where(peer)).y).toBeCloseTo(from);
    expect(await lift(peer)).toMatchObject({ y: from, startedAt: returning.startedAt, nextAt: 0 });
  } finally {
    await peer.close();
  }
});

test("both floors share switch pressure and finish the first call before returning", async ({ page, browser }) => {
  const peer = await browser.newPage();
  try {
    await Promise.all([openWorld(page, "hall"), openWorld(peer, "hall")]);
    for (const p of [page, peer]) await expect.poll(async () => (await lift(p))?.shared).toBe(true);
    const upper = { x: LIFT.x, y: SUMMIT, z: LIFT.upperPadZ };
    const lower = { x: LIFT.x, y: LIFT.low, z: LIFT.z };
    const topFirst = (await lift(page))!.y === LIFT.low;
    await teleport(page, topFirst ? upper : lower);
    await peer.waitForFunction(({ low, high }) => {
      const y = window.__kordi!.lift!.y;
      return y > low + .5 && y < high - .5;
    }, LIFT);
    const trip = (await lift(peer))!.startedAt;
    await teleport(peer, topFirst ? lower : upper);
    await page.waitForFunction(() => {
      const v = window.__kordi!.lift!;
      return v.nextAt > 0 && v.lower > .8 && v.upper > .8;
    });
    expect((await lift(page))!.nextAt).toBe(trip + LIFT.durationMs + LIFT.dwellMs);
    const first = topFirst ? SUMMIT : LIFT.low;
    for (const p of [page, peer]) {
      await p.waitForFunction(({ y, id }) => {
        const v = window.__kordi!.lift!;
        return v.y === y && v.startedAt === id;
      }, { y: first, id: trip }, { timeout: 8000 });
    }
    const last = topFirst ? LIFT.low : SUMMIT;
    for (const p of [page, peer]) {
      await expect.poll(async () => (await lift(p))!.y).toBe(last);
      expect((await lift(p))!.nextAt).toBe(0);
    }
    const waiting = await where(topFirst ? peer : page);
    expect(Math.hypot(waiting.x - LIFT.x, waiting.z - LIFT.z)).toBeLessThan(.2);
  } finally {
    await peer.close();
  }
});
