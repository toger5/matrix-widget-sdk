import { defineConfig, devices } from "@playwright/test";

/** End-to-end tests: the widget runs in the widget host's DevBackend (e2e/README.md). */
export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.spec.ts",
  outputDir: "test-results",
  timeout: 30_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  // Reduced motion: no view transitions. Opening the extra panel with one (ExtraPanel.tsx) crashes the
  // renderer of Playwright's Chromium builds (1.65: headless shell and new headless) in the
  // cross-origin widget iframe; Chrome stable runs it fine (checked with `channel: "chrome"`).
  use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 }, contextOptions: { reducedMotion: "reduce" } },
  webServer: [
    { command: "npm run dev -w @matrix-widget-tools/widget-host", url: "http://localhost:5173", reuseExistingServer: true, timeout: 60_000, cwd: "../.." },
    { command: "npm run dev", url: "http://localhost:5176", reuseExistingServer: true, timeout: 60_000 },
  ],
});
