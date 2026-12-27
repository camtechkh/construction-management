// Runs before every build: applies new files in migrations/ once each, then
// creates the first admin account if there are no users yet.
import { readdir, readFile } from "node:fs/promises";
import pg from "pg";
import { hashPassword } from "../lib/password.mjs";

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) {
  console.warn("[migrate] DATABASE_URL is not set. Skipping: connect Neon to this Vercel project, then redeploy.");
  process.exit(0);
}

const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  await client.query("BEGIN");
  await client.query("SELECT pg_advisory_xact_lock(727274)");
  await client.query("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, at timestamptz DEFAULT now())");
  const done = new Set((await client.query("SELECT name FROM schema_migrations")).rows.map((r) => r.name));
  const dir = new URL("../migrations/", import.meta.url);
  for (const name of (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort()) {
    if (done.has(name)) continue;
    await client.query(await readFile(new URL(name, dir), "utf8"));
    await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [name]);
    console.log(`[migrate] applied ${name}`);
  }
  const { rows } = await client.query("SELECT count(*)::int AS n FROM users");
  if (rows[0].n === 0) {
    const password = process.env.ADMIN_PASSWORD;
    if (!password || password.length < 8) {
      console.warn("[migrate] No users yet. Set ADMIN_PASSWORD (8+ characters) and redeploy to create the admin account.");
    } else {
      const username = process.env.ADMIN_USERNAME?.trim() || "admin";
      await client.query("INSERT INTO users (username, name, role, password_hash) VALUES ($1, $1, 'admin', $2)", [
        username,
        await hashPassword(password),
      ]);
      console.log(`[migrate] created admin account "${username}"`);
    }
  }
  await client.query("COMMIT");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}
