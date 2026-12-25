import { defineConfig, devices } from "playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: true,
  // Matrix-style authenticated checks visit many routes (including axe scans)
  // in one test; allow enough headroom under parallel workers.
  timeout: 90_000,
  expect: { timeout: 10_000 },
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3000",
    trace: "on-first-retry",
    // Playwright's default headless launch uses chromium-headless-shell, where
    // Next.js client-side same-pathname query navigations can stall. Launch the
    // bundled full Chromium binary in new-headless mode instead (playwright
    // treats it as headed unless --headless=new is passed explicitly).
    headless: false,
    launchOptions: {
      args: ["--headless=new"],
    },
  },
  webServer: {
    command: "npm run dev",
    url: "http://127.0.0.1:3000/login",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
