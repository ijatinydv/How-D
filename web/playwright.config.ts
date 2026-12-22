import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  workers: 1,
  globalSetup: "./tests/e2e/preview.mjs",
  use: {
    baseURL: process.env.HOWD_TEST_URL,
    channel: process.env.HOWD_BROWSER || "chrome",
    screenshot: "only-on-failure",
  },
});
