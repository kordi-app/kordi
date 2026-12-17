import { execFile } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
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

test("a local GLB can be reviewed without publishing, and rendering uses its selected view", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?preview=session");
  const file = page.locator('input[type="file"]');
  await file.setInputFiles({ name: "broken.glb", mimeType: "model/gltf-binary", buffer: Buffer.from("bad") });
  await expect(page.getByRole("alert")).toContainText("24MB");
  await file.setInputFiles("public/world/fish/models/koi.glb");
  await expect(page.getByText(/정점 색상 1\/1 · 변형 TailSweep, FinFlex/)).toBeVisible({ timeout: 12000 });
  const night = page.getByRole("button", { name: "야간" });
  await night.press("Enter");
  await expect(night).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("checkbox", { name: "환경광 반사" }).press("Space");
  const side = page.getByRole("button", { name: "측면" });
  await side.click();
  const waiting = page.waitForEvent("download");
  await page.getByRole("button", { name: "검수표 PNG" }).click();
  const sheet = await waiting;
  expect(sheet.suggestedFilename()).toBe("koi-review.png");
  const png = await readFile(await sheet.path());
  expect(png.toString("ascii", 1, 4)).toBe("PNG");
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([2408, 1460]);
  await expect(side).toHaveAttribute("aria-pressed", "true");
  await expect(night).toHaveAttribute("aria-pressed", "true");

  await page.route("**/__studio/ai/render?*", (route) => route.fulfill({ status: 503 }));
  await page.getByRole("checkbox", { name: "투명 배경" }).check();
  const request = page.waitForRequest("**/__studio/ai/render?*");
  await page.getByRole("button", { name: "Full HD 렌더" }).click();
  const job = await request;
  expect(Object.fromEntries(new URL(job.url()).searchParams)).toEqual({
    light: "night", yaw: "90", pitch: "8", background: "transparent",
  });
  expect(job.postDataBuffer()?.toString("ascii", 0, 4)).toBe("glTF");
  await expect(page.getByText(/Blender를 찾지 못했어요/)).toBeVisible();
  await page.getByRole("button", { name: "세션 모델 보기" }).click();
  await expect(page.getByRole("heading", { name: "koi" })).toHaveCount(0);
});

test("a lamp can be inspected as a GLB and closed without leaving the workshop", async ({ page }) => {
  await page.goto("/?workshop=lamp&lang=en");
  const launch = page.getByRole("button", { name: "Review and render" });
  await launch.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "Full HD render" })).toBeEnabled({ timeout: 12000 });
  await expect(dialog.getByText(/Triangles/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(launch).toBeFocused();
});
