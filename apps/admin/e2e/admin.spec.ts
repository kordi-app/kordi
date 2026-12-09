import { expect, test, type Page } from "@playwright/test";

test("a game cookie cannot open the administrator console", async ({ page, baseURL }) => {
  await page.context().addCookies([{ url: baseURL, name: "kordi_at", value: "game-cookie-fixture" }]);
  const denied = await page.request.get("/api/admin/session");
  expect(denied.status()).toBe(401);
  expect(denied.headers()["cache-control"]).toContain("no-store");
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "관리자 로그인" })).toBeVisible();
  await expect(page.getByRole("searchbox")).toHaveCount(0);
});

async function signIn(page: Page, password = "fixture password only") {
  await page.getByLabel("이메일", { exact: true }).fill("root@example.test");
  await page.getByLabel("비밀번호", { exact: true }).fill(password);
  await page.getByRole("button", { name: "로그인", exact: true }).click();
}

test("invalid and cross-origin login attempts cannot open the administrator console", async ({ page }) => {
  const forged = await page.request.post("/api/auth/login", {
    headers: { Origin: "https://foreign.example.test" },
    form: { email: "root@example.test", password: "fixture password only" },
  });
  expect(forged.status()).toBe(403);
  await page.goto("/");
  await signIn(page, "wrong password fixture");
  await expect(page.getByRole("alert").filter({ hasText: "이메일 또는 비밀번호" })).toBeVisible();
  await expect(page.getByRole("searchbox")).toHaveCount(0);
});

test("the dedicated login creates an HttpOnly session and supports keyboard and mobile lookup", async ({ page }, info) => {
  await page.goto("/");
  await signIn(page);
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
  await expect(page.getByRole("heading", { name: "관리자 로그인" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "물결연주자" })).toHaveCount(0);
});

test("same-origin logout revokes the admin session without accepting a cross-origin request", async ({ page }) => {
  await page.goto("/");
  await signIn(page);
  const logout = page.getByRole("button", { name: "로그아웃" });
  await expect(logout).toBeVisible();
  const forged = await page.request.post("/api/auth/logout", { headers: { Origin: "https://www.kordi.online" } });
  expect(forged.status()).toBe(403);
  await logout.click();
  await expect(page.getByRole("heading", { name: "관리자 로그인" })).toBeVisible();
  expect((await page.request.get("/api/admin/session")).status()).toBe(401);
});
