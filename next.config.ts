import type { NextConfig } from "next";
import { resolve } from "node:path";

const qaCoverage = process.env.PRODUCT_FLOW_QA_APP_COVERAGE === "1";
const playwrightDevelopment = process.env.PRODUCT_FLOW_PLAYWRIGHT_DEV === "1";
const nextConfig: NextConfig = {
  distDir: qaCoverage
    ? playwrightDevelopment
      ? ".next/qa-development"
      : ".next/qa-production"
    : playwrightDevelopment
      ? ".next/playwright"
      : ".next",
  ...(qaCoverage && {
    turbopack: {
      rules: {
        "*": {
          condition: { all: [{ not: "foreign" }, { path: /(?:^|\/)src\/.+\.tsx?$/ }] },
          loaders: [resolve("scripts/qa-instrument-source.cjs")],
        },
      },
    },
  }),
  output: process.env.PRODUCT_FLOW_STANDALONE === "1" ? "standalone" : undefined,
  serverExternalPackages: ["@prisma/adapter-mssql"],
  // Next's development log writes feed back into HMR invalidation on this Windows workspace.
  experimental: { mcpServer: false },
  poweredByHeader: false,
  outputFileTracingIncludes: {
    "/api/v1/staff/orders/*/invoice": [
      "./node_modules/@fontsource-variable/vazirmatn/files/vazirmatn-arabic-wght-normal.woff2",
      "./node_modules/@fontsource-variable/vazirmatn/files/vazirmatn-latin-wght-normal.woff2",
    ],
  },
  outputFileTracingExcludes: {
    "/*": [
      "./data/local/**/*",
      "./data/runtime/**/*",
      "./data/mock/users.json",
      "./data/mock/roles.json",
      "./data/mock/account-types.json",
    ],
  },
  images: {
    imageSizes: [160, 320],
    deviceSizes: [640, 1280],
    formats: ["image/webp"],
  },
};

export default nextConfig;
