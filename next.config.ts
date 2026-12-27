import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page is per-user and must show live stock, so Cache Components (static
  // shells, forms kept alive between navigations) is deliberately left off.
  // Menu pages are fetched ahead of the click; a copy may be shown for up to 30 seconds.
  // Saving anything clears these copies at once.
  experimental: { staleTimes: { dynamic: 30, static: 30 } },
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

export default nextConfig;
