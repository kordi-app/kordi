import { expect, test, type Page } from "@playwright/test";

async function chord(page: Page, keys: string[]) {
  for (const key of keys) await page.keyboard.down(key);
  for (const key of keys.toReversed()) await page.keyboard.up(key);
}
const correct = (page: Page) => page.getByRole("status").filter({ hasText: /^맞았어요\.$/ });
const cMajorB = [["k", ";", "1", "5"], ["j", ";", "1", "5"], ["j", "l", ";", "3"]];

test("A-form lesson explains the other valid form, allows correction and remembers the take", async ({ page }) => {
  await page.goto("/ko/chord-practice");
  await page.getByRole("link", { name: "재즈 9·13과 A/B폼" }).click();
  const form = page.getByRole("button", { name: /^보이싱 과제/ });
  await form.click();
  await page.getByRole("menuitemradio", { name: "A폼 연결" }).click();
  await expect(page).toHaveURL(/lesson=ja0/);
  await page.reload();
  await expect(form).toHaveText("A폼 연결");
  await page.getByRole("button", { name: "건반 안내로 연습" }).click();
  await expect(form).toBeDisabled();
  const chart = page.getByRole("figure");
  await expect(chart.locator("[data-current-chord]")).toContainText("Dm7");
  await chord(page, cMajorB[0]);
  await expect(page.getByRole("status").filter({ hasText: /Dm9 화음은 맞아요.*F/ })).toBeVisible();
  await chord(page, ["f", "h", "k", ";"]);
  await expect(correct(page)).toBeVisible();
  await expect(chart.locator("[data-current-chord]")).toContainText("G7");
  await expect(page.locator("[data-common]")).toHaveCount(3);
  await chord(page, ["f", "h", "j", ";"]);
  await expect(correct(page)).toBeVisible();
  await expect(chart.locator("[data-current-chord]")).toContainText("CM7");
  await chord(page, ["d", "g", "j", "l"]);
  await expect(page.getByRole("region", { name: "연습 결과" })).toBeVisible();
  await page.goto("/ko/chord-practice/accompaniment?lesson=jb1");
  await page.getByRole("button", { name: "익힌 조·폼 섞기" }).click();
  await expect(form).toHaveText("A폼 연결");
  await expect(page.getByRole("button", { name: /^조성/ })).toHaveText("C");
});

test("the half-bar melody accepts B-form playing from the plain chord symbols", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/ko/chord-practice/accompaniment?lesson=jshort0");
  const chart = page.getByRole("figure");
  await expect(chart.getByRole("listitem")).toHaveCount(2);
  await page.getByRole("button", { name: "안내 없이 연주" }).click();
  for (const [i, name] of ["Dm7", "G7", "CM7"].entries()) {
    await expect(chart.locator("[data-current-chord]")).toContainText(name);
    await expect(page.locator("[data-hint]")).toHaveCount(0);
    await chord(page, cMajorB[i]);
    await expect(correct(page)).toBeVisible();
  }
  await expect(page.getByRole("region", { name: "연습 결과" })).toBeVisible();
});

test("a different voicing remains distinguishable in the finished take", async ({ page }) => {
  await page.goto("/ko/chord-practice/accompaniment?lesson=ja0");
  await page.getByRole("button", { name: "안내 없이 연주" }).click();
  await expect(page.locator("[data-current-chord]")).toContainText("Dm7");
  await chord(page, cMajorB[0]);
  const result = page.getByRole("region", { name: "연습 결과" });
  await expect(result).toContainText("화음은 맞고 배치가 다른 마디 1개");
  await result.getByRole("button", { name: "마디별 결과" }).click();
  await expect(page.getByRole("dialog")).toContainText("Dm9 화음은 맞아요");
});
