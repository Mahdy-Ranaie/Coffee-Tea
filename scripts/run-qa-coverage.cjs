const { spawnSync } = require("node:child_process");
const { mkdirSync, mkdtempSync } = require("node:fs");
const { join, resolve } = require("node:path");

const root = resolve(__dirname, "..");
const cache = join(root, ".cache");
mkdirSync(cache, { recursive: true });
const directory = mkdtempSync(join(cache, "qa-counters-"));
const env = {
  ...process.env,
  PRODUCT_FLOW_QA_COVERAGE_DIRECTORY: directory,
  PRODUCT_FLOW_QA_APP_COVERAGE: "1",
  PRODUCT_FLOW_PLAYWRIGHT_DEV: "0",
  PRODUCT_FLOW_STANDALONE: "0",
  NODE_OPTIONS: [process.env.NODE_OPTIONS, "--require=./scripts/qa-capture.cjs"]
    .filter(Boolean)
    .join(" "),
  PLAYWRIGHT_JSON_OUTPUT_FILE: "test-results/playwright-results.json",
};
const tools = { ...env, PRODUCT_FLOW_QA_APP_COVERAGE: "0", PRODUCT_FLOW_QA_TOOL_COVERAGE: "1" };

/** Runs an isolated test command and propagates setup, suite or threshold failures. */
function run(args, options = env) {
  const result = spawnSync(process.execPath, args, { cwd: root, env: options, stdio: "inherit" });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

const fixtures = run(["scripts/generate-auth-fixtures.cjs"], tools);
const quality = fixtures || run(["scripts/test-quality.cjs"], tools);
const build = run(["node_modules/next/dist/bin/next", "build"]);
if (build) {
  process.exitCode = build;
} else {
  const browser = run([
    "node_modules/@playwright/test/cli.js",
    "test",
    "--workers=1",
    "--timeout=120000",
    "--reporter=list,json",
  ]);
  const vitest = run([
    "node_modules/vitest/vitest.mjs",
    "run",
    "--coverage",
    "--reporter=default",
    "--reporter=json",
    "--outputFile=coverage/vitest-results.json",
  ]);
  process.exitCode = quality || browser || vitest;
}
