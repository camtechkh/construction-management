import "dotenv/config";
import { defineConfig } from "prisma/config";

// Migrations need a direct connection. Neon's Vercel integration calls it DATABASE_URL_UNPOOLED.
const url = process.env.DIRECT_URL || process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || "";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  datasource: { url },
});
