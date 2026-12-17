import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { unzipSync } from "three/examples/jsm/libs/fflate.module.js";

test("library renders a filtered selection into a ZIP and opens game scenes", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?preview=library");
  const search = page.getByRole("searchbox", { name: "에셋 검색" });
  await search.fill("koi.glb");
  await page.getByRole("checkbox", { name: /검색 결과 전체 선택/ }).check();
  await search.fill("beret.glb");
  await page.getByRole("checkbox", { name: "베레모 선택" }).check();
  await page.getByRole("button", { name: "베레모 열기" }).press("Enter");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "게임에서 보기" }).click();
  await expect(dialog.getByRole("button", { name: "게임 화면 PNG" })).toBeEnabled();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "선택 렌더 (2)" }).click();
  await expect(page.getByText(/2 \/ 2 완료/)).toBeVisible({ timeout: 10000 });
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "ZIP 저장" }).click();
  const archive = unzipSync(await readFile(await (await downloading).path()));
  expect(Object.keys(archive)).toEqual(["001-koi.png", "002-beret.png"]);
  for (const data of Object.values(archive)) {
    expect(Buffer.from(data).readUInt32BE(16)).toBe(1280);
    expect(Buffer.from(data).readUInt32BE(20)).toBe(960);
  }
  await page.getByRole("button", { name: /^게임 장면/ }).click();
  await page.getByRole("button", { name: "피아노 고양이" }).click();
  await expect(dialog.getByRole("button", { name: "게임 화면 PNG" })).toBeEnabled();
});

test("a changed catalog in an open tab updates the model URL without reloading the application", async ({ page }) => {
  await page.goto("/?preview=library");
  await page.getByRole("searchbox").fill("koi.glb");
  await page.getByRole("button", { name: "비단잉어 열기" }).click();
  const origin = await page.evaluate(() => performance.timeOrigin);
  const glb = page.getByRole("link", { name: "GLB 저장" });
  const first = await glb.getAttribute("href");
  await page.route("**/studio-catalog.json", async route => {
    const catalog = await (await route.fetch()).json();
    catalog.revision = "next";
    catalog.entries.find((entry: { id: string }) => entry.id === "koi").revision = "replacement";
    await route.fulfill({ json: catalog });
  });
  await expect(glb).toHaveAttribute("href", /v=replacement$/, { timeout: 9000 });
  expect(await glb.getAttribute("href")).not.toEqual(first);
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(origin);
});

test("the shared sheet keeps the catalog interactive and preserves the viewport in full screen", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/?preview=library");
  const cards = page.getByRole("listitem").getByRole("button", { name: / 열기$/ });
  const panel = page.getByRole("dialog");
  const next = panel.getByRole("button", { name: "다음 에셋" });
  await cards.first().press("Enter");
  await expect(panel).toHaveAttribute("data-slot", "sheet-content");
  await expect(panel).toHaveAttribute("aria-modal", "false");
  await expect(panel).toHaveAttribute("data-side", "right");
  await expect(panel).toHaveCSS("transition-duration", "0s");
  await expect(page.locator("[data-slot=sheet-overlay]")).toHaveCount(0);
  const left = (await panel.boundingBox())!.x;
  expect(left).toBeCloseTo(1440 * 0.55, 0);
  expect(await cards.evaluateAll((items, edge) => items.every(item => item.getBoundingClientRect().right <= edge), left)).toBe(true);
  await expect(panel.getByRole("button", { name: "이전 에셋" })).toBeDisabled();
  await cards.nth(1).click();
  await expect(panel).toHaveText(/2 \/ \d+/);
  await page.keyboard.press("ArrowRight");
  await expect(cards.nth(2)).toHaveAttribute("aria-expanded", "true");
  const search = page.getByRole("searchbox");
  await search.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(panel).toHaveText(/3 \/ \d+/);
  await next.click();
  await expect(panel).toHaveText(/4 \/ \d+/);
  await panel.getByRole("button", { name: "노을" }).click();
  await panel.getByRole("button", { name: "전체화면", exact: true }).click();
  await expect(panel).toHaveAttribute("aria-modal", "true");
  await expect(panel).toHaveCSS("width", "1440px");
  await expect(panel.getByRole("button", { name: "노을" })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(panel).toHaveAttribute("aria-modal", "false");
  await cards.last().click();
  await expect(panel).toHaveText(/18 \/ \d+/);
  await page.keyboard.press("ArrowRight");
  await expect(panel).toHaveText(/19 \/ \d+/);
  await expect(cards.first()).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("ArrowLeft");
  await expect(panel).toHaveText(/18 \/ \d+/);
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(cards.last()).toBeFocused();
});

test("mobile previews use a bottom sheet and follow the filtered order", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?preview=library");
  await page.getByRole("searchbox").fill("piano-tabby.glb");
  await page.getByRole("button", { name: "피아노 고양이 열기" }).click();
  const panel = page.getByRole("dialog", { name: "피아노 고양이" });
  await expect(panel).toHaveAttribute("data-side", "bottom");
  await expect(panel).toHaveAttribute("aria-modal", "true");
  await expect(panel.getByText("삼각형 25,000개 이상")).toBeVisible();
  await expect(panel.getByRole("button", { name: "다음 에셋" })).toBeDisabled();
  await expect(panel).toHaveCSS("bottom", "0px");
  expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await panel.getByRole("button", { name: "미리보기 닫기" }).click();
  await expect(panel).toHaveCount(0);
  await expect(page.getByRole("searchbox")).toHaveValue("piano-tabby.glb");
});
