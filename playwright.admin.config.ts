import { defineConfig } from "@playwright/test";

const web = "http://localhost:3511";
const api = "http://127.0.0.1:3512";

export default defineConfig({
  testDir: "apps/admin/e2e",
  workers: 1,
  use: {
    baseURL: web, browserName: "chromium", headless: true, screenshot: "only-on-failure",
    launchOptions: { args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] },
  },
  reporter: "list",
  webServer: [
    { command: "node apps/admin/e2e/fake-api.mjs", url: `${api}/health`, env: { ADMIN_WEB_ORIGIN: web } },
    {
      command: "pnpm admin:build && pnpm --filter @kordi/admin exec next start --port 3511",
      url: web,
      timeout: 120_000,
      env: { ADMIN_WEB_ORIGIN: web, KORDI_API_ORIGIN: api },
    },
  ],
});
