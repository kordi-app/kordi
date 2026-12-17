import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { collectErrors, openWorld, waitForRegion, where } from "./world";

test("the hidden profiler captures slow frames, supports F3 and exports a local report", async ({ page }) => {
  const errors = collectErrors(page);
  await openWorld(page, "hall");
  const panel = page.locator("[data-world-performance]");
  await expect(page.locator("section[aria-busy=false] canvas").first()).toBeVisible();
  await expect(panel).toHaveCount(0);
  // Delay one animation tick on purpose, with the panel still closed.
  await page.evaluate(() => new Promise<void>((resolve) => {
    requestAnimationFrame(() => {
      const end = performance.now() + 160;
      while (performance.now() < end) { /* simulate main-thread work */ }
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });
  }));
  await page.keyboard.press("F3");
  await expect(panel).toBeVisible();
  await expect(panel).toContainText(/\d+ FPS/);
  await expect(panel.locator("dd").nth(2)).not.toHaveText("0");
  await expect(panel.locator("dd").nth(3)).not.toHaveText("0");
  const before = await where(page);
  await page.keyboard.down("ArrowDown");
  await expect.poll(async () => (await where(page)).z).toBeGreaterThan(before.z + .2);
  await page.keyboard.up("ArrowDown");
  await panel.locator("summary").focus();
  await page.keyboard.press("Enter");
  const download = page.waitForEvent("download");
  await panel.getByRole("button", { name: /JSON/ }).click();
  const file = await download;
  const report = JSON.parse(await readFile(await file.path(), "utf-8"));
  expect(report.spikes).toEqual(expect.arrayContaining([expect.objectContaining({
    region: "hall", players: 1, quality: "minimal", recentGpuMs: null,
  })]));
  expect(Math.max(...report.spikes.map((s: { frameMs: number }) => s.frameMs))).toBeGreaterThan(100);
  await page.keyboard.press("F3");
  await expect(panel).toHaveCount(0);
  await page.reload();
  await waitForRegion(page, "hall");
  await page.keyboard.press("F3");
  await panel.locator("summary").click();
  await expect(panel.locator("li").first()).toBeVisible();
  await panel.getByRole("button", { name: "초기화" }).click();
  expect(await page.evaluate(() => localStorage.getItem("kordi:v1:world.frame-spikes"))).toBe("[]");
  expect(errors).toEqual([]);
});

test("touch access and close work without GPU timers or a function key", async ({ page }) => {
  const errors = collectErrors(page);
  await page.setViewportSize({ width: 390, height: 780 });
  await page.addInitScript(() => {
    const enable = WebGL2RenderingContext.prototype.getExtension;
    WebGL2RenderingContext.prototype.getExtension = new Proxy(enable, {
      apply(target, receiver, args) {
        return args[0].includes("disjoint_timer_query") ? null : Reflect.apply(target, receiver, args);
      },
    });
  });
  await page.goto("/en?quality=minimal&region=citadel&perf=1");
  await waitForRegion(page, "citadel");
  const panel = page.locator("[data-world-performance]");
  await expect(panel).toContainText("N/A");
  await panel.getByRole("button", { name: "Close performance panel" }).click();
  await expect(panel).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("F3 exports the GLBs drawn in the hall separately from frame spikes", async ({ page }) => {
  const errors = collectErrors(page);
  await openWorld(page, "hall");
  await page.keyboard.press("F3");
  const panel = page.locator("[data-world-performance]");
  await panel.getByRole("button", { name: "에셋 측정 (3초)" }).click();
  const save = panel.getByRole("button", { name: "에셋 JSON 저장" });
  await expect(save).toBeVisible();
  const downloading = page.waitForEvent("download");
  await save.click();
  const report = JSON.parse(await readFile(await (await downloading).path(), "utf8"));
  expect(report).toMatchObject({ kind: "kordi-assets", version: 1, region: "hall", quality: "minimal" });
  expect(report.frames).toBeGreaterThan(0);
  expect(report.elapsedMs).toBeGreaterThanOrEqual(3000);
  expect(report.assets).toContainEqual(expect.objectContaining({
    path: "models/hall-trees.glb", screen: expect.objectContaining({ calls: expect.any(Number) }),
    shadow: { calls: 0, triangles: 0 },
  }));
  expect(report.assets.find((row: { path: string }) => row.path === "models/hall-trees.glb").screen.calls).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
