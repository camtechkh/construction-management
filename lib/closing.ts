import "server-only";
import type { PoolClient } from "pg";
import { query } from "./db";
import { UserError } from "./errors";
import { day, today } from "./format";
import { asDate, like } from "./params";

export type By = "day" | "week" | "month" | "range";
export type Period = { by: By; from: string; to: string; anchor: string };

const shift = (date: string, days: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** Turns the address of the closing page into a period. Weeks run Monday to Sunday; no period ends after today. */
export function readPeriod(params: Record<string, string>): Period {
  const now = today();
  const by = (["day", "week", "month", "range"] as const).find((b) => b === params.by) ?? "day";
  const past = (d: string | null) => (d && d <= now ? d : now);
  if (by === "range") {
    const to = past(asDate(params.to));
    const from = asDate(params.from) ?? `${to.slice(0, 8)}01`;
    return { by, from: from > to ? to : from, to, anchor: to };
  }
  const anchor = past(asDate(params.date));
  let from = anchor;
  let to = anchor;
  if (by === "week") {
    from = shift(anchor, -((new Date(`${anchor}T00:00:00Z`).getUTCDay() + 6) % 7));
    to = shift(from, 6);
  } else if (by === "month") {
    from = `${anchor.slice(0, 8)}01`;
    to = shift(`${shift(from, 31).slice(0, 8)}01`, -1);
  }
  return { by, from, to: past(to), anchor };
}

/** A date inside the period before and the period after, or null once that would be in the future. */
export function neighbours(p: Period) {
  const next = p.by === "month" ? shift(p.from, 31).slice(0, 8) + "01" : shift(p.from, p.by === "week" ? 7 : 1);
  return { previous: shift(p.from, -1), next: next <= today() ? next : null };
}

export async function closingReport(from: string, to: string, filter: { q?: string; category?: string } = {}) {
  const only = [like(filter.q), filter.category || null];
  const [materials, projects, [t]] = await Promise.all([
    query(
      `SELECT * FROM (
         SELECT m.id, m.code, m.name, m.unit,
           coalesce(sum(v.delta) FILTER (WHERE v.date < $1), 0) AS opening,
           coalesce(sum(v.delta) FILTER (WHERE v.date >= $1 AND v.type = 'in'), 0) AS received,
           coalesce(-sum(v.delta) FILTER (WHERE v.date >= $1 AND v.type = 'out'), 0) AS issued,
           coalesce(sum(v.delta) FILTER (WHERE v.date >= $1 AND v.type = 'adjust'), 0) AS adjusted,
           coalesce(sum(v.delta), 0) AS closing,
           sum(v.delta * v.unit_price) FILTER (WHERE v.date >= $1 AND v.type = 'in') AS cost
         FROM materials m JOIN movements v ON v.material_id = m.id AND NOT v.voided AND v.date <= $2
         WHERE ($3::text IS NULL OR concat_ws(' ', m.code, m.name) ILIKE $3) AND ($4::text IS NULL OR m.category = $4)
         GROUP BY m.id) r
       WHERE opening <> 0 OR received <> 0 OR issued <> 0 OR adjusted <> 0 OR closing <> 0
       ORDER BY name, id`,
      [from, to, ...only],
    ),
    query(
      `SELECT p.name AS project, m.code, m.name, m.unit, -sum(v.delta) AS qty
       FROM movements v JOIN materials m ON m.id = v.material_id LEFT JOIN projects p ON p.id = v.project_id
       WHERE v.type = 'out' AND v.invoice_id IS NULL AND NOT v.voided AND v.date BETWEEN $1 AND $2
         AND ($3::text IS NULL OR concat_ws(' ', m.code, m.name) ILIKE $3) AND ($4::text IS NULL OR m.category = $4)
       GROUP BY p.id, p.name, m.id ORDER BY p.name NULLS LAST, m.name`,
      [from, to, ...only],
    ),
    query(
      `SELECT count(*) FILTER (WHERE out_date BETWEEN $1 AND $2) AS out,
              count(*) FILTER (WHERE returned_date BETWEEN $1 AND $2) AS returned,
              count(*) FILTER (WHERE out_date <= $2 AND (returned_date IS NULL OR returned_date > $2)) AS still_out
       FROM loans WHERE NOT voided`,
      [from, to],
    ),
  ]);
  const cost = materials.reduce((n, m) => n + (m.cost ?? 0), 0);
  return { materials, projects, tools: t, cost };
}

/** Refuses to touch stock, sales or money in a closed period. Holds off a closing until this transaction ends. */
export async function assertOpen(c: PoolClient, ...dates: string[]) {
  await c.query("SELECT pg_advisory_xact_lock_shared(727275)");
  const { rows } = await c.query("SELECT max(to_date) AS lock FROM closings WHERE NOT sample");
  const lock = rows[0].lock as string | null;
  const bad = lock && dates.find((d) => d <= lock);
  if (bad) throw new UserError("បញ្ជីបានបិទរហូតដល់ {0} ដូច្នេះមិនអាចបញ្ចូល ឬកែទិន្នន័យថ្ងៃទី {1} បានទេ។ សូមឱ្យ Admin បើកបញ្ជីវិញជាមុនសិន", day(lock), day(bad));
}
