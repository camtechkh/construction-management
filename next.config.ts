import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Menu pages are fetched ahead of the click and a copy may be shown for up to 30 seconds.
  // Saving anything clears these copies at once.
  experimental: { staleTimes: { dynamic: 30, static: 30 } },
  // The drawings of the sample data are read by the server.
  outputFileTracingIncludes: { "/api/files/[id]": ["./public/images/sample/*"] },
  poweredByHeader: false,
  turbopack: { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
  headers: async () => [
    {
      source: "/(.*)",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "same-origin" },
        { key: "Strict-Transport-Security", value: "max-age=31536000" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ],
    },
  ],
};

export default nextConfig;
