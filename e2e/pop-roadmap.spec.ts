import { expect, test, type Page } from "@playwright/test";

const pagePath = "/ko/chord-practice";
const next = (page: Page) => page.getByRole("button", { name: /^다음 레슨/ });

const chordKeys: Record<string, string[]> = { C: ["a", "d", "g"], Am: ["h", "k", ";"], F: ["f", "h", "k"], G: ["g", "j", "l"] };

async function playChord(page: Page, symbol: string) {
  const keys = chordKeys[symbol];
  for (const key of keys) await page.keyboard.down(key);
  for (const key of [...keys].reverse()) await page.keyboard.up(key);
}

async function playFourBars(page: Page) {
  const bars = page.getByRole("figure").getByRole("listitem");
  for (let bar = 0; bar < 4; bar++) {
    const measure = bars.nth(bar);
    const symbol = await measure.locator("strong").evaluate(el => el.lastChild?.textContent);
    expect(["C", "Am", "F", "G"]).toContain(symbol);
    await page.waitForFunction(index =>
      Boolean(document.querySelectorAll("figure li")[index]?.querySelector('[data-current-beat="1"]')),
      bar, { polling: "raf" });
    await playChord(page, symbol!);
  }
}

test("a guest learns both shapes, resumes after reload and reads a different chart to finish", async ({ page }) => {
  await page.goto(pagePath);
  await page.getByRole("button", { name: "첫 레슨 시작" }).click();
  await expect(page.getByRole("heading", { name: "C와 Am 짚기" })).toBeFocused();
  await playChord(page, "C");
  await expect(page.getByText("라 · 도 · 미")).toBeVisible();
  await playChord(page, "Am");
  await expect(next(page)).toContainText("네 박마다 코드 바꾸기");
  await page.goto("/ko?quality=minimal", { waitUntil: "domcontentloaded" });
  await page.getByRole("link", { name: "네 박마다 코드 바꾸기 이어하기" }).click();
  await expect(page.getByRole("heading", { name: "네 박마다 코드 바꾸기" })).toBeVisible();
  await page.getByRole("button", { name: "이어서 연습" }).click();
  await playFourBars(page);
  await next(page).click();
  const chart = await page.getByRole("figure").locator("strong").evaluateAll(nodes => nodes.map(n => n.lastChild?.textContent));
  expect(chart).toHaveLength(4);
  expect(chart).not.toEqual(["C", "Am", "C", "Am"]);
  await expect(page.locator('[data-hint="true"]')).toHaveCount(0);
  await playFourBars(page);
  await expect(page.getByRole("heading", { name: "레슨을 마쳤어요" })).toBeVisible();
  await next(page).click();
  const chords = await page.getByRole("figure").locator("strong").evaluateAll(nodes => nodes.map(n => n.lastChild?.textContent).sort());
  expect(chords).toEqual(["Am", "C", "F", "G"]);
  await playFourBars(page);
  await expect(page.getByRole("heading", { name: "레슨을 마쳤어요" })).toBeVisible();
  await page.getByRole("button", { name: "로드맵으로" }).click();
  await expect(page.getByText("레슨 4/4 완료")).toBeVisible();
  await page.reload();
  await expect(page.getByText("레슨 4/4 완료")).toBeVisible();
});

test.describe("mobile", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test("touch-sized screen allows single-note input and retrying a failed save", async ({ page }) => {
    await page.addInitScript(() => {
      const write = Storage.prototype.setItem;
      let failed = false;
      Storage.prototype.setItem = function (key, value) {
        if (!failed && key.startsWith("kordi:pop-roadmap:")) {
          failed = true;
          throw Error("Storage temporarily unavailable");
        }
        return write.call(this, key, value);
      };
    });
    await page.goto(pagePath);
    await expect(page.getByRole("link", { name: "바로 연습" })).toBeInViewport();
    await page.getByRole("button", { name: "첫 레슨 시작" }).click();
    for (const midi of [48, 52, 55, 57, 60, 64]) {
      const key = page.locator('[data-midi="' + midi + '"]');
      const bounds = (await key.boundingBox())!;
      await key.tap({ position: { x: 14, y: Math.floor(bounds.height * 0.85) } });
    }
    await expect(page.getByRole("alert").filter({ hasText: "저장하지 못했어요" })).toBeVisible();
    await page.getByRole("button", { name: "다시 저장" }).click();
    await expect(next(page)).toBeVisible();
  });
});

test("member roadmap uses the account record and preserves the guest's place", async ({ page, context }) => {
  await context.addCookies([{ name: "kordi_at", value: "local-fixture", domain: "localhost", path: "/" }]);
  let saved = false;
  await page.route("**/api/backend/accompaniment/progress", async route => {
    if (route.request().method() === "PUT") {
      expect(route.request().postDataJSON()).toEqual({ lesson: "popshape", mode: "guided", results: ["MATCHED", "MATCHED"] });
      saved = true;
    }
    const row = { lesson: "popshape", mode: "guided", bestMatched: 2, bestOnTime: 0, lastPracticedAt: "2026-01-01T00:00:00Z" };
    await route.fulfill({ json: route.request().method() === "PUT" ? row : saved ? [row] : [] });
  });
  await page.goto(pagePath);
  await page.getByRole("button", { name: "첫 레슨 시작" }).click();
  await playChord(page, "C");
  await expect(page.getByText("라 · 도 · 미")).toBeVisible();
  await playChord(page, "Am");
  await expect(next(page)).toBeVisible();
  expect(saved).toBe(true);
  await page.reload();
  await expect(page.getByRole("button", { name: "이어서 연습" })).toBeVisible();
  await context.clearCookies();
  await page.reload();
  await expect(page.getByRole("button", { name: "첫 레슨 시작" })).toBeVisible();
});
