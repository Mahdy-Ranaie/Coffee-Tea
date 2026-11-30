import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const integratedCoverage = Boolean(process.env.PRODUCT_FLOW_QA_COVERAGE_DIRECTORY);
const loader: typeof import("./scripts/qa-instrument-source.cjs") | undefined = integratedCoverage
  ? createRequire(import.meta.url)("./scripts/qa-instrument-source.cjs")
  : undefined;
const sourceFile =
  /(?:\/src\/.*\.tsx?|\/scripts\/.*\.(?:cjs|mjs)|\/[^/]+\.config\.(?:ts|mts|mjs))$/;

export default defineConfig({
  plugins: loader
    ? [
        {
          name: "qa-source-coverage",
          enforce: "pre",
          transform(source, id) {
            if (sourceFile.test(id) && !id.includes("/node_modules/") && !id.endsWith(".d.ts"))
              return loader.instrument(source, id);
          },
        },
      ]
    : [],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // Vitest runs the server modules in Node, outside Next's React Server condition.
      "server-only": fileURLToPath(new URL("./node_modules/server-only/empty.js", import.meta.url)),
    },
  },
  test: {
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"],
    coverage: {
      ...(integratedCoverage
        ? {
            provider: "custom" as const,
            customProviderModule: "./scripts/qa-coverage-provider.mjs",
          }
        : { provider: "v8" as const }),
      include: ["src/**/*.{ts,tsx}", "scripts/**/*.{cjs,mjs}", "*.{ts,mts,mjs}"],
      exclude: ["**/*.d.ts", "scripts/**/*.test.cjs"],
      reporter: ["text-summary", "json-summary", "json", "html"],
      reportOnFailure: true,
      thresholds: { lines: 85, branches: 80, functions: 85, statements: 85 },
    },
  },
});
