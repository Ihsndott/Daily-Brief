import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/browser",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3001",
    channel: "chrome",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "node --import ./tests/fixtures/mock-services.js --import ./tests/fixtures/mock-editorial-gemini.js ./node_modules/next/dist/bin/next start --port 3001 --hostname 127.0.0.1",
    env: { GEMINI_API_KEY: "isolated-stage75-key", NEWSENSE_TEST_FIXTURE_ONLY: "1", GEMINI_REQUESTS_PER_MINUTE: "20" },
    url: "http://127.0.0.1:3001",
    reuseExistingServer: false,
    timeout: 30000,
  },
});
