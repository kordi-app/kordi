import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });

test("open accompaniment from home and replay without scrolling on a phone", async ({ page }) => {
  await page.goto("/ko?quality=minimal", { waitUntil: "domcontentloaded" });
  const shortcuts = page.getByRole("navigation", { name: "연습 바로가기" });
  await expect(shortcuts.getByRole("link", { name: "자유 연주" })).toHaveAttribute("href", /\/piano$/);
  await expect(shortcuts.getByRole("link")).toHaveCount(1);
  await page.getByRole("button", { name: "Toggle Sidebar" }).click();
  await page.getByRole("link", { name: "코드 연습", exact: true }).click();
  await page.getByRole("button", { name: "첫 레슨 시작", exact: true }).click();
  await page.getByRole("button", { name: "로드맵으로" }).click();
  await page.getByRole("link", { name: "장르별 반주 연습" }).click();

  await page.getByRole("button", { name: /^반주 과제/ }).click();
  await page.getByRole("menuitemradio", { name: "재즈 ii–V–I", exact: true }).click();
  const keyboard = page.getByRole("group", { name: "피아노 건반" });
  const keyboardY = async () => (await keyboard.boundingBox())!.y;
  const restingY = await keyboardY();
  const chart = page.getByRole("figure", { name: "코드 악보" });
  const chord = chart.locator("[data-current-chord]");
  await expect(chart.getByRole("listitem")).toHaveCount(3);
  await expect(chart.getByRole("listitem").first()).toContainText("Dm7");
  await expect(page.getByRole("button", { name: "안내 없이 연주" })).toBeInViewport();
  const bounds = (await keyboard.boundingBox())!;
  expect(bounds.y).toBeGreaterThanOrEqual(0);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(640);
  await page.getByRole("button", { name: "안내 없이 연주" }).click();
  await expect(chord).toContainText("G7");

  const result = page.getByRole("region", { name: "연습 결과" });
  await expect(result).toBeVisible();
  expect(Math.abs(await keyboardY() - restingY)).toBeLessThan(2);
  await expect(result.getByRole("button", { name: "다시 연주" })).toBeInViewport();
  await result.getByRole("button", { name: "마디별 결과" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("listitem")).toHaveCount(3);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  await result.getByRole("button", { name: "다시 연주" }).click();
  await expect(page.getByRole("status").filter({ hasText: "안내 없이 연주" })).toBeVisible();
  await page.getByRole("button", { name: "정지" }).click();
});

test("read a mid-bar change and retry two bars at the marked place", async ({ page }) => {
  await page.goto("/ko/chord-practice/accompaniment?lesson=jazz2");
  const chart = page.getByRole("figure", { name: "코드 악보" });
  const measures = chart.getByRole("listitem");
  await expect(measures).toHaveCount(4);
  await page.getByRole("button", { name: "건반 안내로 연습" }).click();
  await expect(measures.nth(0).locator("[data-current-chord]")).toContainText("Dm7");
  await page.keyboard.down("f");
  await page.keyboard.down("k");
  await page.keyboard.up("k");
  await page.keyboard.up("f");
  await expect(measures.nth(0).locator("[data-current-beat='3']")).toBeVisible();
  await expect(measures.nth(0).locator("[data-current-chord]")).toContainText("G7");
  await expect(page.locator('[data-midi="59"][data-hint]')).toBeVisible();

  const result = page.getByRole("region", { name: "연습 결과" });
  await result.getByRole("button", { name: "마디별 결과" }).click();
  const firstBar = page.getByRole("dialog").getByRole("listitem").first();
  await expect(firstBar.getByRole("definition").first()).toHaveText(/박자에 맞았어요|조금 늦었어요/);
  await expect(firstBar.getByRole("definition").last()).toHaveText("다시 연습해 봐요");
  await page.getByRole("dialog").getByRole("button", { name: "2–3마디 연습" }).click();
  await expect(page.getByText("61 BPM")).toBeVisible();
  await expect(measures.nth(1)).toHaveAttribute("aria-current", "step");
  await expect(measures.nth(2)).toHaveAttribute("aria-current", "step");
  await expect(result.getByRole("heading")).toContainText("2–3마디");
  await expect(result.getByText("0/2", { exact: true })).toBeVisible();
  await result.getByRole("button", { name: "전체 다시 연주" }).click();
  await expect(page.getByText("76 BPM")).toBeVisible();
  await expect(measures.first()).toHaveAttribute("aria-current", "step");
  await page.getByRole("button", { name: "정지" }).click();
});

for (const viewport of [{ width: 360, height: 640 }, { width: 1440, height: 900 }]) {
  test(`jazz keyboard uses the chart width and opens on the voicing at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/ko/chord-practice/accompaniment?lesson=jintro0");
    const chart = page.getByRole("figure", { name: "코드 악보" });
    const keyboard = page.getByRole("group", { name: "피아노 건반" });
    const sheet = (await chart.boundingBox())!;
    const keys = (await keyboard.boundingBox())!;
    expect(keys.y + keys.height).toBeLessThanOrEqual(viewport.height);
    expect(await keyboard.getByRole("button").count()).toBe(37);
    const visibleKeys = await keyboard.evaluate(group => {
      let viewport = group.parentElement!;
      while (getComputedStyle(viewport).overflowX !== "auto") viewport = viewport.parentElement!;
      const rect = viewport.getBoundingClientRect();
      return { x: rect.x, width: rect.width };
    });
    expect(visibleKeys.x).toBeCloseTo(sheet.x, 0);
    expect(visibleKeys.width).toBeCloseTo(sheet.width, 0);
    if (viewport.width > 700) expect(keys.width).toBeCloseTo(sheet.width, 0);

    // The extremes of each exercise must be reachable immediately on a phone,
    // even when switching to a B form in a different register.
    const expectInKeyboard = async (midi: number) => {
      await expect.poll(async () => {
        const key = (await keyboard.locator(`[data-midi="${midi}"]`).boundingBox())!;
        return key.x >= sheet.x - 1 && key.x + key.width <= sheet.x + sheet.width + 1;
      }).toBe(true);
    };
    for (const midi of [52, 64]) await expectInKeyboard(midi);
    const form = page.getByRole("button", { name: /^보이싱 과제/ });
    await form.click();
    await expect(page.getByRole("menuitemradio", { name: "셸에서 9·13으로" })).toBeChecked();
    await page.getByRole("menuitemradio", { name: "B폼 연결" }).click();

    const keyMenu = page.getByRole("button", { name: /^조성/ });
    await expect(form).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(keyMenu).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.down("f");
    await expect(page.locator("[data-midi][data-active]")).toHaveCount(0);
    await page.keyboard.up("f");
    await expect(page.getByRole("menuitemradio", { name: "F", exact: true })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(keyMenu).toBeFocused();
    await expect(keyMenu).toHaveText("C");
    await keyMenu.click();
    await page.getByRole("menuitemradio", { name: "F", exact: true }).click();
    await expect(page).toHaveURL(/lesson=jb1/);
    await page.reload();
    await expect(keyMenu).toHaveText("F");
    for (const midi of [64, 74]) await expectInKeyboard(midi);
  });
}

test("the playing surface fits a short phone in free play, quick practice and the first lesson", async ({ page }) => {
  const keyboard = page.getByRole("group", { name: "피아노 건반" });
  const expectKeysInView = async () => {
    const bounds = (await keyboard.boundingBox())!;
    expect(bounds.y).toBeGreaterThanOrEqual(0);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(640);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  };
  await page.goto("/ko/piano");
  await page.getByRole("button", { name: /소리 켜고 시작하기/ }).click();
  await expectKeysInView();
  await expect(keyboard.locator('[tabindex="0"]')).toHaveCount(1);
  await keyboard.getByRole("button", { name: "C4", exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  const sharp = keyboard.locator('[data-midi="61"]');
  await expect(sharp).toBeFocused();
  await page.keyboard.down("Space");
  await expect(sharp).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.up("Space");
  await expect(sharp).toHaveAttribute("aria-pressed", "false");
  await page.goto("/ko/chord-practice?mode=quick");
  await page.getByRole("button", { name: "시작", exact: true }).click();
  await expectKeysInView();
  await page.goto("/ko/chord-practice");
  await page.getByRole("button", { name: "첫 레슨 시작" }).click();
  await expectKeysInView();
});
