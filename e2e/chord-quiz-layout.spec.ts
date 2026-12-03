import { expect, test } from "@playwright/test";

for (const width of [360, 1440]) {
  test(`quiz fits the question, keyboard and result actions at ${width}px`, async ({ page, context }) => {
    const height = width === 360 ? 640 : 900;
    await page.setViewportSize({ width, height });
    await context.addCookies([{ name: "kordi_at", value: "layout-fixture", domain: "localhost", path: "/" }]);
    const questions = ["C", "Am"].map((name, i) => ({
      id: i + 1, chordKey: name[0], chordType: i ? "MINOR" : "MAJOR", name, notes: i ? "A,C,E" : "C,E,G", difficulty: "EASY",
    }));
    await page.route("**/api/backend/quiz/sessions", route => route.fulfill({ json: {
      sessionId: "layout", timePerQuestionMs: 2400, countdownMs: 1000, maxTotalScore: 400, questions,
    } }));
    await page.route("**/api/backend/quiz/sessions/layout/result", route => route.fulfill({ json: {
      best: 100, totalScore: 0, correctCount: 0, totalCount: 2, results: questions.map(() => ({ correct: false, score: 0 })), improved: false, rank: 2,
    } }));

    await page.goto("/ko/chord-quiz");
    const easy = page.getByRole("button", { name: /쉬움/ });
    const hard = page.getByRole("button", { name: /어려움/ });
    const first = (await easy.boundingBox())!;
    const last = (await hard.boundingBox())!;
    if (width === 360) expect(last.y).toBeGreaterThan(first.y + first.height);
    else expect(last.y).toBe(first.y);
    await easy.click();
    const progress = page.getByRole("timer");
    await expect(progress).toBeVisible();
    const keys = page.getByRole("group", { name: "피아노 건반" });
    const viewport = (await keys.locator("xpath=ancestor::*[contains(@class,'overflow-x-auto')][1]").boundingBox())!;
    const heading = page.getByRole("heading", { name: "코드 퀴즈" });
    expect(viewport.x).toBeCloseTo((await heading.boundingBox())!.x, 0);
    expect(viewport.y + viewport.height).toBeLessThanOrEqual(height);
    await expect(page.getByText("C", { exact: true }).first()).toBeInViewport();

    await expect(page.getByRole("heading", { name: "결과" })).toBeVisible();
    await expect(page.getByRole("button", { name: "다시하기" })).toBeInViewport();
    await expect(page.getByRole("link", { name: "틀린 코드 복습하기" })).toBeInViewport();
    await page.getByRole("button", { name: "난이도 선택", exact: true }).click();
    await expect(easy).toBeVisible();
  });
}
