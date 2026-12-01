import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);

/**
 * E2E runs against `next dev` with zero credentials: PGlite, local storage,
 * the mock mailbox, and the test-only clock (E2E_TEST_HOOKS=1, never active in
 * production). Tests share one server and one clock, so they run serially.
 */
export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"], ["json", { outputFile: "test-results/e2e-results.json" }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "chromium-mobile", use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } } },
    { name: "chromium-desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    { name: "webkit-mobile", use: { ...devices["iPhone 14"], viewport: { width: 390, height: 844 } } },
    { name: "webkit-desktop", use: { ...devices["Desktop Safari"], viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    command: `npx next dev -p ${PORT}`,
    url: `http://localhost:${PORT}/`,
    timeout: 180_000,
    reuseExistingServer: !process.env.CI,
    env: {
      E2E_TEST_HOOKS: "1",
      NEXT_DIST_DIR: ".next-e2e",
      CRON_SECRET: "e2e-cron-secret",
      PGLITE_DATA_DIR: ".local-db/e2e-pglite",
      LOCAL_STORAGE_DIR: ".local-storage/e2e",
    },
  },
});
