import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

it.each([
  ["0", "0", ".next", false],
  ["0", "1", ".next/playwright", false],
  ["1", "0", ".next/qa-production", true],
  ["1", "1", ".next/qa-development", true],
] as const)(
  "isolates build artifacts for coverage flag %s and development flag %s",
  async (coverage, development, directory, instrumented) => {
    vi.stubEnv("PRODUCT_FLOW_QA_APP_COVERAGE", coverage);
    vi.stubEnv("PRODUCT_FLOW_PLAYWRIGHT_DEV", development);
    vi.stubEnv("PRODUCT_FLOW_STANDALONE", instrumented ? "0" : "1");
    const { default: config } = await import("../../next.config");
    expect(config.distDir).toBe(directory);
    expect(Boolean(config.turbopack?.rules)).toBe(instrumented);
    expect(config.output).toBe(instrumented ? undefined : "standalone");
    expect(config.outputFileTracingExcludes?.["/*"]).toEqual(
      expect.arrayContaining(["./data/local/**/*", "./data/runtime/**/*"]),
    );
  },
);
