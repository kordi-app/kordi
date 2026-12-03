import { expect, test } from "@playwright/test";

test("keep first takes across visits and practice the recurring transition", async ({ page }) => {
  test.setTimeout(160_000);
  await page.setViewportSize({ width: 390, height: 760 });
  const enter = async () => {
    await page.goto("/ko/chord-practice/accompaniment");
    await page.getByRole("button", { name: "팝 실력 체크" }).click();
  };
  await enter();
  await expect(page.getByRole("figure", { name: "코드 악보" })).toHaveCount(0);
  // Play every marked chord except G → Am, plus one other change in the baseline.
  await page.evaluate(() => {
    const played = new WeakSet<Element>();
    const keys: Record<string, string[]> = { C: ["KeyA","KeyD","KeyG"], G: ["KeyG","KeyJ","KeyL"], Am: ["KeyH","KeyK","Semicolon"], F: ["KeyF","KeyH","KeyK"] };
    new MutationObserver(() => {
      const measure = document.querySelector('li[aria-current="step"]');
      if (!measure || played.has(measure)) return;
      played.add(measure);
      const region = measure.closest("section")?.getAttribute("aria-label");
      const i = Array.from(measure.parentElement!.children).indexOf(measure);
      if ((region === "연습 전" && (i === 2 || i === 3)) || (region === "연습 후" && i === 4)) return;
      const chord = measure.querySelector("[data-current-chord]")?.lastChild?.textContent ?? "";
      for (const code of keys[chord] ?? []) window.dispatchEvent(new KeyboardEvent("keydown", { code }));
      setTimeout(() => { for (const code of keys[chord] ?? []) window.dispatchEvent(new KeyboardEvent("keyup", { code })); }, 180);
    }).observe(document.body, { subtree: true, attributes: true, childList: true });
  });
  await page.getByRole("button", { name: "첫 악보 연주" }).click();
  await expect(page.getByText("제때 친 마디 6/8")).toBeVisible({ timeout: 45_000 });
  const breakdown = page.getByText("늦거나 놓친 마디 2개");
  await breakdown.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText(/3마디 · G → Am/)).toBeVisible();
  // The other error is tied with G → Am, so the earlier transition is offered first.
  await page.getByRole("button", { name: "G → Am 두 마디 연습" }).click();
  await expect(page.getByRole("button", { name: "새 악보로 확인" })).toBeVisible({ timeout: 22_000 });
  await page.getByRole("button", { name: "새 악보로 확인" }).click();
  await expect(page.getByText("제때 친 마디 7/8")).toBeVisible({ timeout: 45_000 });
  await expect(page.getByText("새 악보에서 제때 친 마디가 1개 늘었어요.")).toBeVisible();
  await expect(page.getByRole("button", { name: "G → Am 두 마디 연습" })).toBeVisible();
  await enter();
  await expect(page.getByText("제때 친 마디 6/8")).toBeVisible();
  await expect(page.getByRole("button", { name: "다음 날 악보 연주" })).toHaveCount(0);
  await page.clock.setFixedTime(new Date(Date.now() + 86_400_000));
  await enter();
  await page.getByRole("button", { name: "다음 날 악보 연주" }).click();
  await expect(page.getByRole("figure", { name: "코드 악보" })).toBeVisible();
  await page.getByRole("button", { name: "연주 중단" }).click();
  await expect(page.getByText(/중단 · \d+\/8마디 연주/)).toBeVisible();
  await expect(page.getByRole("button", { name: "첫 악보 연주" })).toHaveCount(0);
});

test("another tab cannot replay an opened first chart", async ({ page, context }) => {
  const openCourse = async (tab: typeof page) => {
    await tab.goto("/ko/chord-practice/accompaniment");
    await tab.getByRole("button", { name: "팝 실력 체크" }).click();
  };
  await openCourse(page);
  await page.getByRole("button", { name: "첫 악보 연주" }).click();
  await expect(page.getByRole("figure", { name: "코드 악보" })).toBeVisible();
  const another = await context.newPage();
  await openCourse(another);
  await expect(another.getByRole("button", { name: "중단으로 기록하기" })).toBeVisible();
  await expect(another.getByRole("button", { name: "첫 악보 연주" })).toHaveCount(0);
  await page.close();
  await another.getByRole("button", { name: "중단으로 기록하기" }).click();
  await expect(another.getByText("중단 · 0/8마디 연주")).toBeVisible();
  await expect(another.getByRole("button", { name: "G → Am 두 마디 연습" })).toBeVisible();
});
