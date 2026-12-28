import "server-only";
import { query } from "./db";
import { today } from "./format";
import { asDate, asId, like } from "./params";

/** What a list page's address may contain. Each list uses the parts that make sense for it. */
export type ListParams = Partial<Record<"q" | "category" | "low" | "type" | "status" | "show" | "project" | "user" | "from" | "to", string>>;

const localDate = (column: string) => `(${column} AT TIME ZONE 'Asia/Phnom_Penh')::date`;

/** Collects WHERE conditions with numbered parameters; "?" in a condition stands for its value. */
function where(...conditions: [string, unknown][]) {
  const values: unknown[] = [];
  const parts = conditions
    .filter(([, v]) => v !== null && v !== undefined && v !== false && v !== "")
    .map(([sql, v]) => {
      if (!sql.includes("?")) return sql;
      values.push(v);
      return sql.replaceAll("?", `$${values.length}`);
    });
  return { sql: parts.length ? `WHERE ${parts.join(" AND ")}` : "", values };
}

const run = (select: string, w: ReturnType<typeof where>, order: string, limit: number, offset: number) =>
  query(`${select} ${w.sql} ORDER BY ${order} LIMIT $${w.values.length + 1} OFFSET $${w.values.length + 2}`, [...w.values, limit, offset]);

export function listMaterials(f: ListParams, limit: number, offset: number) {
  return run(
    `SELECT m.*, ${localDate("m.created_at")} AS added, count(*) OVER () AS total FROM materials m`,
    where(
      ["NOT m.archived", true],
      ["concat_ws(' ', m.code, m.name, m.brand, m.spec, m.barcode, m.supplier) ILIKE ?", like(f.q)],
      ["m.category = ?", f.category],
      ["m.qty <= m.min_qty", !!f.low],
      [`${localDate("m.created_at")} >= ?`, asDate(f.from)],
      [`${localDate("m.created_at")} <= ?`, asDate(f.to)],
    ),
    "m.name, m.id",
    limit,
    offset,
  );
}

/** live leaves out entries that were deleted. */
export function listMovements(f: ListParams & { material?: number; live?: boolean }, limit: number, offset: number) {
  return run(
    `SELECT v.*, abs(v.delta) AS qty, m.code, m.name, m.unit, m.photo_id, p.name AS project, u.name AS user_name, count(*) OVER () AS total
     FROM movements v JOIN materials m ON m.id = v.material_id JOIN users u ON u.id = v.created_by
     LEFT JOIN projects p ON p.id = v.project_id`,
    where(
      ["v.material_id = ?", f.material],
      ["concat_ws(' ', m.code, m.name, v.person, v.ref_no, u.name) ILIKE ?", like(f.q)],
      ["m.category = ?", f.category],
      ["v.type = ?", f.type],
      ["v.project_id = ?", asId(f.project)],
      ["v.date >= ?", asDate(f.from)],
      ["v.date <= ?", asDate(f.to)],
      ["NOT v.voided", !!f.live],
    ),
    "v.date DESC, v.id DESC",
    limit,
    offset,
  );
}

export function listTools(f: ListParams, limit: number, offset: number) {
  return run(
    `SELECT t.*, ${localDate("t.created_at")} AS added, l.id AS loan_id, l.borrower, p.name AS project, count(*) OVER () AS total
     FROM tools t LEFT JOIN loans l ON l.tool_id = t.id AND l.returned_date IS NULL AND NOT l.voided
     LEFT JOIN projects p ON p.id = l.project_id`,
    where(
      ["NOT t.archived", true],
      ["concat_ws(' ', t.code, t.name, t.brand, t.model, t.serial_no) ILIKE ?", like(f.q)],
      ["t.category = ?", f.category],
      ["t.status = ?", f.status],
      [`${localDate("t.created_at")} >= ?`, asDate(f.from)],
      [`${localDate("t.created_at")} <= ?`, asDate(f.to)],
    ),
    "t.code",
    limit,
    offset,
  );
}

/** show: "open" (still out, the default), "late" (past due) or "all". */
export function listLoans(f: ListParams & { tool?: number; live?: boolean }, limit: number, offset: number) {
  const now = today();
  return run(
    `SELECT l.*, t.code, t.name, t.photo_id, p.name AS project, (l.returned_date IS NULL AND l.due_date < '${now}') AS late, count(*) OVER () AS total
     FROM loans l JOIN tools t ON t.id = l.tool_id LEFT JOIN projects p ON p.id = l.project_id`,
    where(
      ["l.tool_id = ?", f.tool],
      ["concat_ws(' ', t.code, t.name, l.borrower, l.phone) ILIKE ?", like(f.q)],
      ["t.category = ?", f.category],
      ["l.returned_date IS NULL AND NOT l.voided", f.show !== "all"],
      ["l.due_date < ?", f.show === "late" && now],
      ["l.project_id = ?", asId(f.project)],
      ["l.out_date >= ?", asDate(f.from)],
      ["l.out_date <= ?", asDate(f.to)],
      ["NOT l.voided", !!f.live],
    ),
    "(l.returned_date IS NULL AND NOT l.voided) DESC, l.out_date DESC, l.id DESC",
    limit,
    offset,
  );
}

export function listProjects(f: ListParams, limit: number, offset: number) {
  return run(
    `SELECT p.*, ${localDate("p.created_at")} AS added, count(*) OVER () AS total,
       (SELECT count(*) FROM movements v WHERE v.project_id = p.id AND NOT v.voided) AS slips,
       (SELECT count(*) FROM loans l WHERE l.project_id = p.id AND l.returned_date IS NULL AND NOT l.voided) AS tools
     FROM projects p`,
    where(
      ["NOT p.archived", true],
      ["concat_ws(' ', p.name, p.location, p.note) ILIKE ?", like(f.q)],
      [`${localDate("p.created_at")} >= ?`, asDate(f.from)],
      [`${localDate("p.created_at")} <= ?`, asDate(f.to)],
    ),
    "p.name",
    limit,
    offset,
  );
}

export function listActivity(f: ListParams, limit: number, offset: number) {
  return run(
    `SELECT a.*, u.name, u.role, count(*) OVER () AS total FROM audit_log a JOIN users u ON u.id = a.user_id`,
    where(
      ["concat_ws(' ', a.label, a.action, u.name) ILIKE ?", like(f.q)],
      ["a.user_id = ?", asId(f.user)],
      ["a.entity = ?", f.type],
      [`${localDate("a.at")} >= ?`, asDate(f.from)],
      [`${localDate("a.at")} <= ?`, asDate(f.to)],
    ),
    "a.at DESC, a.id DESC",
    limit,
    offset,
  );
}

/** Staff see their own requests; pass null to see everyone's. */
export function listRequests(f: ListParams, onlyUser: number | null, limit: number, offset: number) {
  return run(
    `SELECT r.*, ${localDate("r.requested_at")} AS requested_day, u.name AS requester, v.name AS reviewer, count(*) OVER () AS total FROM change_requests r
     JOIN users u ON u.id = r.requested_by LEFT JOIN users v ON v.id = r.reviewed_by`,
    where(
      ["r.requested_by = ?", onlyUser],
      ["concat_ws(' ', r.label, r.reason, u.name) ILIKE ?", like(f.q)],
      ["r.status = ?", f.status],
      ["r.entity = ?", f.type],
      [`${localDate("r.requested_at")} >= ?`, asDate(f.from)],
      [`${localDate("r.requested_at")} <= ?`, asDate(f.to)],
    ),
    "(r.status = 'pending') DESC, r.requested_at DESC, r.id DESC",
    limit,
    offset,
  );
}

export async function categories(table: "materials" | "tools"): Promise<[string, string][]> {
  const rows = await query(`SELECT DISTINCT category AS v FROM ${table} WHERE category IS NOT NULL AND NOT archived ORDER BY 1`);
  return rows.map((r) => [r.v, r.v]);
}

export async function names(table: "materials" | "tools"): Promise<string[]> {
  return (await query(`SELECT DISTINCT name AS v FROM ${table} WHERE NOT archived ORDER BY 1 LIMIT 300`)).map((r) => r.v);
}

export async function projectOptions(): Promise<[string, string][]> {
  return (await query("SELECT id, name FROM projects WHERE NOT archived ORDER BY name")).map((p) => [String(p.id), p.name]);
}
