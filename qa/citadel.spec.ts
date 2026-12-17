import { expect, test, type Page } from "@playwright/test";
import { freight } from "../src/widgets/piano-world/engine/citadel";
import { openWorld, teleport, where } from "../e2e/world";

const lift = (page: Page) => page.evaluate(() => window.__kordi!.lift);

test("two riders share automatic freight through a jump, a late join and the return trip", async ({ page, browser }) => {
  const peer = await browser.newPage();
  const rides = new Set<number>();
  const channels: number[] = [];
  const commands: string[] = [];
  for (const p of [page, peer]) {
    p.on("websocket", (socket) => {
      if (!socket.url().includes("/ws/world")) return;
      socket.on("framesent", ({ payload }) => {
        const packet = JSON.parse(payload.toString());
        if (packet.t === "openWay" || packet.t === "lift") commands.push(packet.t);
      });
      socket.on("framereceived", ({ payload }) => {
        const packet = JSON.parse(payload.toString());
        if (packet.t === "welcome") channels.push(packet.ch);
        if (packet.t === "moves") for (const player of packet.ps) if (player.ride) rides.add(player.ride);
      });
    });
  }
  try {
    await Promise.all([openWorld(page, "citadel"), openWorld(peer, "citadel")]);
    for (const p of [page, peer]) await expect.poll(async () => (await lift(p))?.shared).toBe(true);
    await teleport(page, { x: freight.x - 0.75, y: freight.low, z: freight.z });
    await teleport(peer, { x: freight.x + 0.75, y: freight.low, z: freight.z });
    // Joining just after departure can leave almost a full cycle before boarding.
    const cycle = 2 * (freight.durationMs + freight.dwellMs);
    await peer.waitForFunction((low) => window.__kordi!.lift!.y === low, freight.low, { timeout: cycle });
    await peer.waitForFunction((low) => window.__kordi!.lift!.y > low + 2, freight.low);
    const trip = (await lift(peer))!.startedAt;
    for (const p of [page, peer]) {
      await expect.poll(() => p.evaluate(() => Math.abs(window.__kordi!.pos.y - window.__kordi!.lift!.y))).toBeLessThan(0.15);
      expect((await lift(p))!.startedAt).toBe(trip);
    }
    await page.keyboard.down("ArrowDown");
    await page.keyboard.down("Space");
    await page.waitForFunction(() => window.__kordi!.airborne);
    await page.waitForFunction((z) => window.__kordi!.pos.z > z + 2.2, freight.z);
    await page.keyboard.up("Space");
    await page.keyboard.up("ArrowDown");
    await expect.poll(async () => (await where(page)).y).toBeCloseTo(freight.low, 1);
    expect((await lift(peer))!.startedAt).toBe(trip);
    expect((await where(peer)).y).toBeGreaterThan(freight.low + 2);
    expect(rides.has(trip)).toBe(true);
    await openWorld(page, "citadel");
    await expect.poll(async () => (await lift(page))?.shared).toBe(true);
    await expect.poll(async () => {
      const [a, b] = await Promise.all([lift(page), lift(peer)]);
      return a && b && a.startedAt === b.startedAt && Math.abs(a.y - b.y) < 1;
    }).toBe(true);
    expect(channels.length).toBeGreaterThanOrEqual(3);
    expect(new Set(channels).size).toBe(1);
    await expect.poll(async () => (await where(peer)).y).toBeCloseTo(freight.high, 1);
    await peer.waitForFunction((high) => window.__kordi!.lift!.y < high - 2, freight.high);
    const returning = trip + freight.durationMs + freight.dwellMs;
    expect((await lift(peer))!.startedAt).toBe(returning);
    await expect.poll(async () => (await where(peer)).y).toBeCloseTo(freight.low, 1);
    expect(rides.has(returning)).toBe(true);
    expect(commands).toEqual([]);
  } finally {
    await peer.close();
  }
});
