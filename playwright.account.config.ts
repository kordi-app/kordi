import { defineConfig } from "@playwright/test";
import world from "./playwright.config";

const port = Number(process.env.KORDI_QA_API_PORT);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("Run pnpm qa:account to start the disposable API and database first.");
}

const baseURL = "http://localhost:3468";
const api = `http://127.0.0.1:${port}`;
// Hardware rendering on Mac keeps the live fishing window playable in headless Chromium.
const macGpu = process.platform === "darwin" && process.env.KORDI_QA_SOFTWARE_GL !== "1";

export default defineConfig(world, {
  testDir: "./qa",
  retries: 0,
  outputDir: "test-results/account",
  reporter: [["list", { printSteps: true }], ["html", { open: "never", outputFolder: "playwright-report/account" }]],
  use: {
    baseURL,
    headless: true,
    actionTimeout: 15_000,
    ...(macGpu && { launchOptions: { args: ["--enable-gpu", "--use-gl=angle", "--use-angle=metal"] } }),
  },
  webServer: {
    command: "pnpm exec next build && pnpm exec next start --hostname 127.0.0.1 -p 3468",
    url: baseURL,
    timeout: 360_000,
    reuseExistingServer: false,
    stdout: "pipe",
    stderr: "pipe",
    env: {
      NEXT_PUBLIC_API_URL: api,
      NEXT_PUBLIC_WORLD_SOCKET_URL: `ws://127.0.0.1:${port}/ws/world`,
      NEXT_PUBLIC_DEBUG_SEAM: "1",
    },
  },
});
