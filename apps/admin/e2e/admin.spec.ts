import { expect, test } from "@playwright/test";

test("game cookies and callbacks without the bound nonce cannot enter the separate admin app", async ({ page, baseURL }) => {
  await page.context().addCookies([{ url: baseURL, name: "kordi_at", value: "game-cookie-fixture" }]);
  const denied = await page.request.get("/api/admin/session");
  expect(denied.status()).toBe(401);
  expect(denied.headers()["cache-control"]).toContain("no-store");
  await page.goto(`/api/auth/callback?code=${"a".repeat(43)}`);
  await expect(page).toHaveURL(/\?error=login_failed$/);
  await expect(page.getByRole("heading", { name: "로그인이 필요해요" })).toBeVisible();
  await expect(page.getByRole("searchbox")).toHaveCount(0);
});

test("a denied Google account sees a restricted view before any player data is shown", async ({ page }) => {
  await page.goto("/api/auth/callback?error=forbidden");
  await expect(page.getByRole("heading", { name: "관리자 권한이 필요해요" })).toBeVisible();
  await expect(page.getByRole("searchbox")).toHaveCount(0);
});

test("the dedicated login creates an HttpOnly session and supports keyboard and mobile lookup", async ({ page }, info) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Google로 로그인" }).click();
  const field = page.getByRole("searchbox", { name: "닉네임 또는 유저 번호" });
  await expect(field).toBeVisible();
  const cookies = await page.context().cookies();
  expect(cookies.find((cookie) => cookie.name === "kordi-admin-session")?.httpOnly).toBe(true);
  expect(cookies.some((cookie) => cookie.name === "kordi-admin-nonce" || cookie.name === "kordi_at")).toBe(false);

  await field.fill("#abc");
  await field.press("Enter");
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByRole("alert").filter({ hasText: "#123 형식" })).toBeVisible();
  await field.fill("#17");
  await field.press("Enter");
  await page.getByRole("button", { name: /물결연주자/ }).press("Enter");
  await expect(page.getByRole("heading", { name: "물결연주자" })).toBeFocused();
  await expect(page.getByRole("row", { name: /호박빛 해마/ })).toBeVisible();
  await expect(page.getByRole("article", { name: "물결연주자" })).toContainText("82");
  await expect(page.getByRole("region", { name: "획득 아이템" })).toContainText("밀물 세일러복");
  await page.setViewportSize({ width: 1280, height: 940 });
  await page.screenshot({ path: info.outputPath("kordi-admin-desktop.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.querySelector(".kordi-ops")!.scrollWidth)).toBeLessThanOrEqual(390);

  await field.fill("#99");
  await field.press("Enter");
  await expect(page.getByRole("heading", { name: "관리자 권한이 필요해요" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "물결연주자" })).toHaveCount(0);
});

test("same-origin logout revokes the admin session without accepting a cross-origin request", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Google로 로그인" }).click();
  const logout = page.getByRole("button", { name: "로그아웃" });
  await expect(logout).toBeVisible();
  const forged = await page.request.post("/api/auth/logout", { headers: { Origin: "https://www.kordi.online" } });
  expect(forged.status()).toBe(403);
  await logout.click();
  await expect(page.getByRole("link", { name: "Google로 로그인" })).toBeVisible();
  expect((await page.request.get("/api/admin/session")).status()).toBe(401);
});
