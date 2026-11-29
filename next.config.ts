import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir: process.env.PRODUCT_FLOW_PLAYWRIGHT_DEV === "1" ? ".next/playwright" : ".next",
  output: process.env.PRODUCT_FLOW_STANDALONE === "1" ? "standalone" : undefined,
  poweredByHeader: false,
  images: {
    imageSizes: [160, 320],
    deviceSizes: [640, 1280],
    formats: ["image/webp"],
  },
};

export default nextConfig;
