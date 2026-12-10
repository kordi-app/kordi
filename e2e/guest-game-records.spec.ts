import { expect, test, type BrowserContext, type Page } from "@playwright/test";

const chord = { id: 19, chordKey: "C", chordType: "MAJOR", name: "C", notes: "C,E,G", difficulty: "EASY" };
const grade = { totalScore: 0, correctCount: 0, totalCount: 1, results: [{ correct: false, score: 0 }] };

async function simulateOAuthReturn(page: Page, context: BrowserContext, path: string) {
  await page.route("**/api/auth/login?*", async (route) => {
    const next = new URL(route.request().url()).searchParams.get("next");
    expect(next).toBe(path);
    await context.addCookies([{ name: "kordi_at", value: "fixture", domain: "localhost", path: "/" }]);
    await route.fulfill({ status: 303, headers: { location: path } });
  });
}

test("a guest can pick again after a quiz session returns no questions", async ({ page }) => {
  let starts = 0;
  await page.route("**/api/backend/guest-play/quiz/start", (route) => {
    starts++;
    return route.fulfill({ json: {
      sessionId: "recovery", timePerQuestionMs: 20_000, countdownMs: 1000, maxTotalScore: 200,
      questions: starts === 1 ? [] : [chord],
    } });
  });
  await page.goto("/ko/chord-quiz");
  const easy = page.getByRole("button", { name: /쉬움/ });
  await easy.click();
  await expect(page.getByRole("alert").filter({ hasText: "문제를 불러오지 못했어요" })).toBeVisible();
  await easy.click();
  await expect(page.getByRole("timer")).toBeVisible();
  expect(starts).toBe(2);
});

test("a guest finishes a quiz, can dismiss login, then saves the same round on return", async ({ page, context }) => {
  const id = "c85a7f24-572e-4691-9ed6-1a30c1a525b7";
  let claims = 0;
  let logins = 0;
  page.on("request", (request) => { if (new URL(request.url()).pathname === "/api/auth/login") logins++; });
  await page.route("**/api/backend/guest-play/quiz/start", (route) => route.fulfill({ json: {
    sessionId: id, timePerQuestionMs: 650, countdownMs: 1000, maxTotalScore: 200, questions: [chord],
  } }));
  await page.route("**/api/backend/guest-play/quiz/finish", (route) => {
    expect(route.request().postDataJSON()).toMatchObject({ id, answers: [{ notes: [], elapsedMs: 650 }] });
    return route.fulfill({ json: grade });
  });
  await page.route("**/api/backend/guest-play/quiz/claim", (route) => {
    expect(route.request().postDataJSON()).toEqual({ id });
    claims++;
    return route.fulfill({ json: { ...grade, best: 0, improved: true, rank: 1 } });
  });
  await simulateOAuthReturn(page, context, "/ko/chord-quiz");

  await page.goto("/ko/chord-quiz");
  await expect(page.getByRole("link", { name: "코드 퀴즈", exact: true })).toBeVisible();
  await page.getByRole("button", { name: /쉬움/ }).click();
  await expect(page.getByRole("heading", { name: "결과" })).toBeVisible();
  const save = page.getByRole("button", { name: "기록 저장", exact: true });
  await expect(save).toBeVisible();
  expect(logins).toBe(0);
  expect(claims).toBe(0);
  const modal = page.getByRole("dialog", { name: "이번 기록을 저장할까요?" });
  await save.click();
  await expect(modal).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(modal).toBeHidden();
  await expect(save).toBeFocused();
  await save.click();
  await modal.getByRole("button", { name: "나중에" }).click();
  await expect(modal).toBeHidden();
  await expect(save).toBeFocused();
  await expect(page.getByRole("heading", { name: "결과" })).toBeVisible();
  expect(logins).toBe(0);
  await save.click();
  await modal.getByRole("button", { name: /Google/ }).click();
  await expect(page.getByText("점수가 저장되었습니다", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "결과" })).toBeVisible();
  await expect(save).toHaveCount(0);
  expect(logins).toBe(1);
  expect(claims).toBe(1);
  expect(await page.evaluate(() => sessionStorage.getItem("kordi:guest-record:quiz"))).toBeNull();
});

test("a guest plays adventure to the end and claims only the finished run after login", async ({ page, context }) => {
  const id = "7d39cbba-042a-404e-9fdf-645d77a6cdde";
  let finished = 0;
  let claims = 0;
  await page.route("**/api/backend/quiz/chords?*", (route) => route.fulfill({ json: [chord] }));
  await page.route("**/api/backend/adventure/rankings", (route) => route.fulfill({ json: [] }));
  await page.route("**/api/backend/guest-play/adventure/start", (route) => route.fulfill({ json: { runId: id } }));
  await page.route("**/api/backend/guest-play/adventure/finish", (route) => {
    expect(route.request().postDataJSON()).toEqual({ id, defeated: 0, score: 0 });
    finished++;
    return route.fulfill({ json: { defeated: 0, score: 0 } });
  });
  await page.route("**/api/backend/guest-play/adventure/claim", (route) => {
    expect(route.request().postDataJSON()).toEqual({ id });
    claims++;
    return route.fulfill({ json: { score: 0, defeated: 0, bestScore: 0, rank: 1, saved: false } });
  });
  await simulateOAuthReturn(page, context, "/ko/chord-adventure");
  await page.clock.install();
  await page.goto("/ko/chord-adventure");
  await expect(page.getByRole("link", { name: "코드 모험", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "모험 시작" }).click();
  await expect(page.getByRole("group", { name: "피아노 건반" })).toBeVisible();
  for (let i = 0; i < 9; i++) await page.clock.fastForward(20_000);
  await expect(page.getByText("쓰러졌어요")).toBeVisible();
  const save = page.getByRole("button", { name: "기록 저장", exact: true });
  await expect(save).toBeVisible();
  expect(finished).toBe(1);
  expect(claims).toBe(0);
  await save.click();
  await page.getByRole("dialog").getByRole("button", { name: /Google/ }).click();
  await expect(page.getByText(/내 최고 0점 · 이번 기록은 역대 1위/)).toBeVisible();
  await expect(save).toHaveCount(0);
  expect(claims).toBe(1);
});
