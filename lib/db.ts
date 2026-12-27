import "server-only";
import { attachDatabasePool } from "@vercel/functions";
import pg, { type PoolClient } from "pg";

pg.types.setTypeParser(1700, Number); // numeric
pg.types.setTypeParser(20, Number); // bigint
pg.types.setTypeParser(1082, (v) => v); // date stays "YYYY-MM-DD", free of time zones

const globals = globalThis as unknown as { pool?: pg.Pool };

function pool() {
  if (!globals.pool) {
    globals.pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
    attachDatabasePool(globals.pool);
  }
  return globals.pool;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>;

export async function query<T extends Row = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
  return (await pool().query<T>(sql, params)).rows;
}

export async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await pool().connect();
  try {
    await c.query("BEGIN");
    const result = await fn(c);
    await c.query("COMMIT");
    return result;
  } catch (error) {
    await c.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    c.release();
  }
}
