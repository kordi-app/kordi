import { execFile } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { expect, test } from "@playwright/test";
import { triangleGlb } from "./triangle-glb";

const run = promisify(execFile);

test("a local MCP publish updates the open 3D preview without reloading it", async ({ page }, info) => {
  await page.goto("/?preview=session");
  await expect(page.getByRole("status")).toContainText("세션에서 보낸 모델을 기다리고 있어요");
  const directory = String(info.config.metadata.previewDirectory);
  await mkdir(join(directory, "inbox"), { recursive: true });
  await writeFile(join(directory, "inbox", "triangle.glb"), triangleGlb());

  async function publish(label: string) {
    return run(process.execPath, ["apps/asset-studio/e2e/mcp-publish.mjs", "triangle.glb", label], {
      env: { ...process.env, KORDI_STUDIO_PREVIEW_DIR: directory }, timeout: 12_000,
    });
  }

  const originalNavigation = await page.evaluate(() => performance.timeOrigin);
  const first = await publish("테스트 소품 A");
  expect(first.stdout).toContain("테스트 소품 A");
  await expect(page.getByRole("heading", { name: "테스트 소품 A" })).toBeVisible({ timeout: 12_000 });
  await expect(page.locator("canvas")).toBeVisible();
  await expect(page.getByText("3D 모델을 불러오는 중…")).toHaveCount(0, { timeout: 12_000 });
  const firstModel = await page.getByRole("link", { name: "GLB 저장" }).getAttribute("href");
  expect(firstModel).toContain("revision=");

  await publish("테스트 소품 B");
  await expect(page.getByRole("heading", { name: "테스트 소품 B" })).toBeVisible({ timeout: 12_000 });
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(originalNavigation);
  expect((await page.request.get(firstModel!)).status()).toBe(404);
  expect((await page.request.get((await page.getByRole("link", { name: "GLB 저장" }).getAttribute("href"))!)).ok()).toBe(true);
});
