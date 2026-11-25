import { defineConfig, devices } from "@playwright/test";
import { APP_ORIGIN, APP_PORT, MOCK_API_URL } from "./tests/fixtures";

// End-to-end tests against a production build of the app, talking to the mock backend
// in tests/e2e/mock-backend.ts. Run with `npm run test:e2e`.
export default defineConfig({
  testDir: "./tests/e2e",
  // One worker: all tests share the mock backend's recorded requests.
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  globalSetup: "./tests/e2e/global-setup.ts",
  use: {
    baseURL: APP_ORIGIN,
    locale: "en-US",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // The backend URL is baked in at build time (the login form calls it from the
    // browser), so the tests need their own build. Never reuse a running server: it
    // could be talking to a real backend.
    command: `npm run build && npm run start -- -p ${APP_PORT}`,
    url: `${APP_ORIGIN}/robots.txt`,
    reuseExistingServer: false,
    timeout: 300_000,
    env: { NEXT_PUBLIC_TEST_API_URL: MOCK_API_URL },
  },
});
