import { defineConfig, devices } from "@playwright/test";

const baseURL = "http://127.0.0.1:3100";

export default defineConfig({
  testDir: "./tests/e2e",
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  use: { baseURL, trace: "retain-on-failure", channel: process.env.PLAYWRIGHT_CHANNEL },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "npm run start -- --hostname 127.0.0.1 --port 3100",
      url: baseURL,
      env: {
        NODE_ENV: "production",
        PRODUCT_FLOW_FIXTURE_TESTS: "1",
        PRODUCT_FLOW_ROLE_NAVIGATION_ENABLED: "false",
        PRODUCT_FLOW_PERSISTENCE: "",
        PRODUCT_FLOW_DB_TARGET: "",
        PRODUCT_FLOW_ML001_ISOLATED_ACCESS: "0",
        PRODUCT_FLOW_DB_APP_URL: "",
        PRODUCT_FLOW_DB_RUNTIME_URL: "",
        PRODUCT_FLOW_DB_GUARDED_WRITER_URL: "",
        DEV_AUTH_ENABLED: "true",
        DEV_CREDENTIAL_AUTH_ENABLED: "true",
      },
      timeout: 60_000,
    },
    {
      command:
        "node scripts/generate-auth-fixtures.cjs --profile=playwright && npm run dev -- --port 3101",
      url: "http://127.0.0.1:3101",
      env: {
        NODE_ENV: "development",
        PRODUCT_FLOW_FIXTURE_TESTS: "1",
        PRODUCT_FLOW_PERSISTENCE: "",
        PRODUCT_FLOW_DB_TARGET: "",
        PRODUCT_FLOW_ML001_ISOLATED_ACCESS: "0",
        PRODUCT_FLOW_DB_APP_URL: "",
        PRODUCT_FLOW_DB_RUNTIME_URL: "",
        PRODUCT_FLOW_DB_GUARDED_WRITER_URL: "",
        DEV_AUTH_ENABLED: "true",
        // TODO: Fake Data - Replace with real authentication and SQL Server.
        DEV_CREDENTIAL_AUTH_ENABLED: "true",
        DEV_AUTH_FIXTURE_PROFILE: "playwright",
        CATALOG_MANAGEMENT_PREVIEW: "true",
        DEV_AUTH_MAILBOX: "playwright",
        PRODUCT_FLOW_ORDER_DATA_DIR: ".cache/playwright-orders-" + process.pid,
        PRODUCT_FLOW_PLAYWRIGHT_DEV: "1",
        PRODUCT_FLOW_ROLE_NAVIGATION_ENABLED: "false",
      },
      timeout: 60_000,
    },
  ],
});
