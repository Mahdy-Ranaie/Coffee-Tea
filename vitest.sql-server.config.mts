import { defineConfig } from "vitest/config";
import base from "./vitest.config.mjs";

export default defineConfig({
  resolve: base.resolve,
  test: {
    include: ["tests/live/isolated-sql-server.test.ts"],
    testTimeout: 40000,
  },
});
