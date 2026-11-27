import { defineConfig, devices } from "@playwright/test";

const baseURL = "http://localhost:3000";
const mockApi = `http://127.0.0.1:${process.env.MOCK_API_PORT ?? 8765}`;

// End-to-end tests for the site. The browser's calls to /api/* are mocked in each test, so
// no database, model or network is needed. The page layout asks the API for the fetch date on
// the server, and /d/[id] reads a stored answer there: both go to e2e/mock-api.mjs, an invented
// stand-in started below. (A dev server that is already running is reused as it is.)
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [["html", { open: "never" }], ["github"]] : "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    {
      command: "node e2e/mock-api.mjs",
      url: `${mockApi}/health`,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: process.env.CI ? "npm run build && npm run start" : "npm run dev",
      url: baseURL,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      env: { API_URL: mockApi },
    },
  ],
});
