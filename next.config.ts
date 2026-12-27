import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page is per-user and must show live stock, so Cache Components (static
  // shells, forms kept alive between navigations) is deliberately left off.
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

export default nextConfig;
