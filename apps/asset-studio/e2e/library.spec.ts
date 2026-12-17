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
