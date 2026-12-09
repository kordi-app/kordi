import { expect, test } from "@playwright/test";

const entry = (nickname: string) => ({
  nickname, profileImageUrl: null, totalScore: 980, correctCount: 9, totalCount: 10,
});

test("overall rankings are public and sign-in returns to the selected friends board", async ({ page, context }) => {
  let friendsRequests = 0;
  let loginRequests = 0;
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/api/rankings?*", (route) => {
    const difficulty = new URL(route.request().url()).searchParams.get("difficulty");
    const nickname = difficulty === "MEDIUM" ? "전체 보통 기록" : "전체 쉬움 기록";
    return route.fulfill({ headers: { "access-control-allow-origin": "*" }, json: { data: [entry(nickname)] } });
  });
  await page.route("**/api/backend/rankings?*", (route) => {
    friendsRequests++;
    const params = new URL(route.request().url()).searchParams;
    expect(params.get("difficulty")).toBe("MEDIUM");
    expect(params.get("scope")).toBe("FRIENDS");
    return route.fulfill({ json: [entry("친구 보통 기록")] });
  });
  await page.route("**/api/auth/login?*", async (route) => {
    loginRequests++;
    const next = new URL(route.request().url()).searchParams.get("next");
    expect(next).toBe("/ko/ranking?friends=MEDIUM");
    await context.addCookies([{ name: "kordi_at", value: "ranking-fixture", domain: "localhost", path: "/" }]);
    await route.fulfill({ status: 303, headers: { location: next! } });
  });

  await page.goto("/ko/ranking");
  await expect(page.getByRole("link", { name: "랭킹", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "리더보드" })).toBeVisible();
  await expect(page.getByText("전체 쉬움 기록")).toBeVisible();
  const medium = page.getByRole("button", { name: "보통", exact: true });
  await medium.click();
  await expect(page.getByText("전체 보통 기록")).toBeVisible();

  const group = page.getByRole("group", { name: "랭킹 범위" });
  const friends = group.getByRole("button", { name: "친구", exact: true });
  const modal = page.getByRole("dialog", { name: /친구 랭킹을 보려면/ });
  await friends.focus();
  await page.keyboard.press("Enter");
  await expect(modal).toBeVisible();
  const pane = page.locator('[data-slot="sidebar-inset"]');
  const sidebar = page.locator('[data-sidebar="sidebar"]');
  const backdrop = pane.locator('[data-slot="dialog-overlay"]');
  const paneBox = (await pane.boundingBox())!;
  const sidebarBox = (await sidebar.boundingBox())!;
  expect(sidebarBox.x + sidebarBox.width).toBeLessThanOrEqual(paneBox.x);
  expect(await backdrop.boundingBox()).toEqual(paneBox);
  await expect.poll(async () => {
    const box = (await modal.boundingBox())!;
    return Math.hypot(box.x + box.width / 2 - paneBox.x - paneBox.width / 2,
      box.y + box.height / 2 - paneBox.y - paneBox.height / 2);
  }).toBeLessThan(1);
  expect(await sidebar.evaluate((element) => {
    const box = element.getBoundingClientRect();
    return element.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2));
  })).toBe(true);
  await page.keyboard.press("Escape");
  await expect(modal).toBeHidden();
  await expect(friends).toBeFocused();
  await expect(group.getByRole("button", { name: "전체" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("전체 보통 기록")).toBeVisible();
  expect(friendsRequests).toBe(0);
  expect(loginRequests).toBe(0);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await friends.click();
  await expect(modal).toHaveCSS("transition-property", "none");
  await modal.getByRole("button", { name: /Google/ }).click();
  await expect(page.getByText("친구 보통 기록")).toBeVisible();
  await expect(medium).toHaveAttribute("aria-pressed", "true");
  await expect(friends).toHaveAttribute("aria-pressed", "true");
  expect(friendsRequests).toBe(1);
  expect(loginRequests).toBe(1);
  expect(errors).toEqual([]);
});
