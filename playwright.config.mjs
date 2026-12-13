import { defineConfig, devices } from "@playwright/test";

const PORT = 3311;

/**
 * Smoke tests against a production build (the service worker registers only in
 * production). `pnpm e2e` builds first; set E2E_SKIP_BUILD=1 to reuse the last build.
 */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    // Traces cost a lot of CPU; turn them on to debug one test with --trace on.
    trace: "off",
    screenshot: "only-on-failure",
  },
  projects: [
    // Chrome on Android is the primary target.
    { name: "android", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: `${process.env.E2E_SKIP_BUILD ? "" : "pnpm build && "}pnpm start -H 127.0.0.1 -p ${PORT}`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
