import "server-only";
import { query } from "./db";
import { asDate, asId, like } from "./params";
import { today } from "./format";

type MovementFilter = { material?: number; q?: string; type?: string; project?: string; from?: string; to?: string };

export function listMovements(f: MovementFilter, limit: number, offset: number) {
  return query(
    `SELECT v.*, abs(v.delta) AS qty, m.code, m.name, m.unit, p.name AS project, u.name AS user_name, count(*) OVER () AS total
     FROM movements v JOIN materials m ON m.id = v.material_id JOIN users u ON u.id = v.created_by
     LEFT JOIN projects p ON p.id = v.project_id
     WHERE ($1::int IS NULL OR v.material_id = $1)
       AND ($2::text IS NULL OR m.name ILIKE $2 OR m.code ILIKE $2 OR v.person ILIKE $2 OR v.ref_no ILIKE $2)
       AND ($3::text IS NULL OR v.type = $3) AND ($4::int IS NULL OR v.project_id = $4)
       AND ($5::date IS NULL OR v.date >= $5) AND ($6::date IS NULL OR v.date <= $6)
     ORDER BY v.date DESC, v.id DESC LIMIT $7 OFFSET $8`,
    [f.material ?? null, like(f.q), f.type ?? null, asId(f.project), asDate(f.from), asDate(f.to), limit, offset],
  );
}

type LoanFilter = { tool?: number; q?: string; show?: string; project?: string };

/** show: "open" (still out), "late" (past due) or "all". */
export function listLoans(f: LoanFilter, limit: number, offset: number) {
  const show = f.show === "all" || f.show === "late" ? f.show : "open";
  return query(
    `SELECT l.*, t.code, t.name, p.name AS project, (l.returned_date IS NULL AND l.due_date < $1) AS late, count(*) OVER () AS total
     FROM loans l JOIN tools t ON t.id = l.tool_id LEFT JOIN projects p ON p.id = l.project_id
     WHERE ($2::int IS NULL OR l.tool_id = $2)
       AND ($3::text IS NULL OR t.name ILIKE $3 OR t.code ILIKE $3 OR l.borrower ILIKE $3)
       AND ($4 = 'all' OR (l.returned_date IS NULL AND NOT l.voided AND ($4 = 'open' OR l.due_date < $1)))
       AND ($5::int IS NULL OR l.project_id = $5)
     ORDER BY (l.returned_date IS NULL AND NOT l.voided) DESC, l.out_date DESC, l.id DESC LIMIT $6 OFFSET $7`,
    [today(), f.tool ?? null, like(f.q), show, asId(f.project), limit, offset],
  );
}
