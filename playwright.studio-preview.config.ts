import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "@playwright/test";

const previewDirectory = mkdtempSync(join(tmpdir(), "kordi-studio-test-"));
const web = "http://127.0.0.1:6011";

export default defineConfig({
  testDir: "apps/asset-studio/e2e",
  metadata: { previewDirectory },
  workers: 1,
  use: {
    baseURL: web, browserName: "chromium", headless: true,
    launchOptions: { args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] },
  },
  webServer: {
    command: "pnpm studio --port 6011",
    url: web,
    timeout: 60_000,
    env: { KORDI_STUDIO_PREVIEW_DIR: previewDirectory },
  },
});
