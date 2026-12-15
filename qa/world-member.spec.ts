import { expect, test, type Page } from "@playwright/test";
import { openWorld, walkUntilMoved } from "../e2e/world";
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
