import "server-only";
import type { PoolClient } from "pg";
import type { User } from "./auth";
import { assertOpen } from "./closing";
import type { Row } from "./db";
import { UserError } from "./errors";
import { fieldsFor, type Entity, type Field, type Values } from "./fields";
import { day, num, today, usd } from "./format";

export type Action = "update" | "delete" | "undo_return";

const TABLE: Record<Entity, string> = {
  material: "materials",
  movement: "movements",
  tool: "tools",
  loan: "loans",
  project: "projects",
  customer: "customers",
  invoice: "invoices",
  cash: "cash",
};

/** Records with a date that a closing locks. */
const DATED: Entity[] = ["movement", "invoice", "cash"];

/** Reads a form into clean values, or throws a message the user can act on. */
export function parseFields(fields: Field[], form: FormData): Values {
  const out: Values = {};
  for (const f of fields) {
    const raw = String(form.get(f.key) ?? "").trim();
    if (!raw) {
      if (f.required) throw new UserError("សូមបំពេញ «{0}»", f.label);
      out[f.key] = null;
    } else if (f.type === "number") {
      out[f.key] = parseNumber(raw, f.label, f.positive, f.money ? 2 : 3);
    } else if (f.type === "photo") {
      if (!/^\d{1,9}$/.test(raw)) throw new UserError("រូបភាពមិនត្រឹមត្រូវ");
      out[f.key] = Number(raw);
    } else if (f.type === "project") {
      const id = Number(raw);
      if (!Number.isInteger(id)) throw new UserError("ការដ្ឋានមិនត្រឹមត្រូវ");
      out[f.key] = id;
    } else if (f.type === "customer") {
      if (!/^\d{1,9}$/.test(raw)) throw new UserError("«{0}» មិនត្រឹមត្រូវ", f.label);
      out[f.key] = Number(raw);
    } else if (f.type === "select") {
      if (!Object.hasOwn(f.options ?? {}, raw)) throw new UserError("«{0}» មិនត្រឹមត្រូវ", f.label);
      out[f.key] = raw;
    } else if (f.type === "date") {
      out[f.key] = parseDate(raw, f.label, f.key !== "due_date");
    } else {
      if (raw.length > 1000) throw new UserError("«{0}» វែងពេក", f.label);
      out[f.key] = raw;
    }
  }
  return out;
}

export function parseNumber(raw: string, label: string, positive = false, digits = 3): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > 1e9) throw new UserError("«{0}» មិនត្រឹមត្រូវ", label);
  const rounded = Math.round(n * 10 ** digits) / 10 ** digits;
  if (positive && rounded === 0) throw new UserError("«{0}» ត្រូវតែធំជាង 0", label);
  return rounded;
}

export function parseDate(raw: string, label: string, notFuture: boolean): string {
  const d = new Date(`${raw}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || Number.isNaN(+d) || d.toISOString().slice(0, 10) !== raw)
    throw new UserError("«{0}» មិនត្រឹមត្រូវ", label);
  if (notFuture && raw > today()) throw new UserError("«{0}» មិនអាចជាថ្ងៃអនាគតបានទេ", label);
  return raw;
}

export async function audit(
  c: PoolClient,
  user: Pick<User, "id">,
  action: string,
  entity: string,
  entityId: number | null,
  label: string,
  detail: object = {},
) {
  await c.query("INSERT INTO audit_log (user_id, action, entity, entity_id, label, detail) VALUES ($1,$2,$3,$4,$5,$6)", [
    user.id,
    action,
    entity,
    entityId,
    label,
    detail,
  ]);
}

/** Loads one live record, locked until the transaction ends. */
export async function lockRecord(c: PoolClient, entity: Entity, id: number): Promise<Row> {
  const gone = entity === "loan" || DATED.includes(entity) ? "voided" : "archived";
  // Whatever touches an invoice locks the invoice first, so two people cannot deadlock.
  if (entity === "movement" || entity === "cash")
    await c.query(`SELECT id FROM invoices WHERE id = (SELECT invoice_id FROM ${TABLE[entity]} WHERE id = $1) FOR UPDATE`, [id]);
  const { rows } = await c.query(`SELECT * FROM ${TABLE[entity]} WHERE id = $1 AND NOT ${gone} FOR UPDATE`, [id]);
  if (!rows[0]) throw new UserError("រកមិនឃើញទិន្នន័យនេះ ឬវាត្រូវបានលុបហើយ");
  return entity === "movement" ? { ...rows[0], qty: Math.abs(rows[0].delta) } : rows[0];
}

export async function describe(c: PoolClient, entity: Entity, row: Row): Promise<string> {
  if (entity === "movement") {
    const m = (await c.query("SELECT code, name, unit FROM materials WHERE id = $1", [row.material_id])).rows[0];
    return `${m.code} ${m.name} ${row.delta > 0 ? "+" : ""}${num(row.delta)} ${m.unit} (${day(row.date)})`;
  }
  if (entity === "loan") {
    const t = (await c.query("SELECT code, name FROM tools WHERE id = $1", [row.tool_id])).rows[0];
    return `${t.code} ${t.name}: ${row.borrower} (${day(row.out_date)})`;
  }
  if (entity === "invoice") {
    const { rows } = await c.query(
      "SELECT x.total, c.name FROM invoices i JOIN invoice_totals x ON x.id = i.id LEFT JOIN customers c ON c.id = i.customer_id WHERE i.id = $1",
      [row.id],
    );
    return [row.code, rows[0].name, usd(rows[0].total), `(${day(row.date)})`].filter(Boolean).join(" ");
  }
  if (entity === "cash") return [usd(row.amount), row.category, row.party, row.ref_no, `(${day(row.date)})`].filter(Boolean).join(" ");
  return row.code ? `${row.code} ${row.name}` : row.name;
}

/** Keeps only the fields whose value really differs from the stored one. */
export function diff(entity: Entity, row: Row, values: Values) {
  const before: Values = {};
  const changes: Values = {};
  for (const { key } of fieldsFor(entity, row)) {
    if (key in values && (row[key] ?? null) !== values[key]) {
      before[key] = row[key] ?? null;
      changes[key] = values[key];
    }
  }
  return { before, changes };
}

/** Rejects actions that can never work, before a request is even filed. */
export function checkAction(entity: Entity, row: Row, action: Action) {
  if (action === "undo_return" && (entity !== "loan" || !row.returned_date))
    throw new UserError("គ្រឿងម៉ូទ័រនេះមិនទាន់បានប្រគល់វិញទេ");
  if (action === "update" && entity === "movement" && row.type === "adjust")
    throw new UserError("ការកែតាមការរាប់មិនអាចកែបានទេ។ សូមលុប រួចរាប់ម្ដងទៀត");
  if (action === "delete" && entity === "material" && row.qty !== 0)
    throw new UserError("មិនអាចលុបបានទេ ព្រោះសម្ភារៈនេះនៅមានក្នុងស្តុក");
  if (action === "delete" && entity === "tool" && row.status === "out")
    throw new UserError("មិនអាចលុបបានទេ ព្រោះគ្រឿងម៉ូទ័រនេះកំពុងប្រើក្រៅឃ្លាំង");
}

/**
 * Applies an edit to a locked record. Admin edits and approved staff requests both
 * come through here, so stock balances and machine status always follow the edit.
 */
export async function applyChange(c: PoolClient, user: User, entity: Entity, row: Row, action: Action, changes: Values) {
  checkAction(entity, row, action);
  await assertDatesOpen(c, entity, row, changes);

  if (action === "update") {
    const { qty, ...columns } = changes;
    if (entity === "movement" && qty !== undefined) {
      const delta = row.type === "out" ? -Number(qty) : Number(qty);
      await addStock(c, row.material_id, delta - row.delta);
      await c.query("UPDATE movements SET delta = $1 WHERE id = $2", [delta, row.id]);
    }
    // Column names come from the field list, never from the request itself.
    const keys = fieldsFor(entity, row).map((f) => f.key).filter((k) => k !== "qty" && k in columns);
    if (keys.length) {
      const set = keys.map((k, i) => `${k} = $${i + 2}`).join(", ");
      await c.query(`UPDATE ${TABLE[entity]} SET ${set} WHERE id = $1`, [row.id, ...keys.map((k) => columns[k])]);
    }
    if (entity === "invoice") {
      await c.query(
        "UPDATE movements v SET date = i.date, person = (SELECT name FROM customers WHERE id = i.customer_id) FROM invoices i WHERE i.id = $1 AND v.invoice_id = i.id",
        [row.id],
      );
      await c.query("UPDATE cash SET party = (SELECT name FROM customers WHERE id = $2) WHERE invoice_id = $1", [row.id, changes.customer_id ?? ("customer_id" in changes ? null : row.customer_id)]);
    }
    await checkInvoice(c, entity === "invoice" ? row.id : row.invoice_id);
    return;
  }

  if (action === "undo_return") {
    const { rowCount } = await c.query(
      "UPDATE tools SET status = 'out' WHERE id = $1 AND status <> 'out' AND NOT archived",
      [row.tool_id],
    );
    if (!rowCount) throw new UserError("គ្រឿងម៉ូទ័រនេះត្រូវបានបើកចេញម្ដងទៀតហើយ ឬត្រូវបានលុប");
    await c.query(
      "UPDATE loans SET returned_date = NULL, return_condition = NULL, return_note = NULL, returned_by = NULL WHERE id = $1",
      [row.id],
    );
    return;
  }

  if (entity === "movement") {
    await addStock(c, row.material_id, -row.delta);
    await c.query("UPDATE movements SET voided = true WHERE id = $1", [row.id]);
    await checkInvoice(c, row.invoice_id);
  } else if (entity === "invoice") {
    if ((await c.query("SELECT 1 FROM cash WHERE invoice_id = $1 AND NOT voided", [row.id])).rowCount)
      throw new UserError("វិក្កយបត្រនេះមានការបង់ប្រាក់។ សូមលុបការបង់ប្រាក់ជាមុនសិន");
    const { rows } = await c.query("UPDATE movements SET voided = true WHERE invoice_id = $1 AND NOT voided RETURNING material_id, delta", [row.id]);
    rows.sort((a, b) => a.material_id - b.material_id);
    for (const line of rows) await addStock(c, line.material_id, -line.delta);
    await c.query("UPDATE invoices SET voided = true WHERE id = $1", [row.id]);
  } else if (entity === "cash") {
    await c.query("UPDATE cash SET voided = true WHERE id = $1", [row.id]);
  } else if (entity === "loan") {
    await c.query("UPDATE loans SET voided = true WHERE id = $1", [row.id]);
    if (!row.returned_date) await c.query("UPDATE tools SET status = 'available' WHERE id = $1", [row.tool_id]);
  } else {
    if (entity === "customer") {
      const { rows } = await c.query("SELECT 1 FROM invoices i JOIN invoice_totals x ON x.id = i.id WHERE i.customer_id = $1 AND NOT i.voided AND x.total > x.paid", [row.id]);
      if (rows.length) throw new UserError("មិនអាចលុបបានទេ ព្រោះអតិថិជននេះនៅជំពាក់ប្រាក់");
    }
    await c.query(`UPDATE ${TABLE[entity]} SET archived = true WHERE id = $1`, [row.id]);
  }
}

/** Refuses edits and deletions of records whose old or new date is in a closed period. */
export async function assertDatesOpen(c: PoolClient, entity: Entity, row: Row, changes: Values) {
  if (DATED.includes(entity)) await assertOpen(c, row.date, String(changes.date ?? row.date));
}

/** An invoice must keep at least one line, and can never be paid more than its total. */
export async function checkInvoice(c: PoolClient, id: number | null) {
  if (!id) return;
  await c.query("SELECT id FROM invoices WHERE id = $1 FOR UPDATE", [id]);
  const { rows } = await c.query(
    "SELECT net, total, paid, EXISTS (SELECT 1 FROM movements WHERE invoice_id = $1 AND NOT voided) AS filled FROM invoice_totals WHERE id = $1",
    [id],
  );
  const { net, total, paid, filled } = rows[0];
  if (!filled) throw new UserError("វិក្កយបត្រត្រូវមានទំនិញយ៉ាងតិចមួយ។ បើចង់លុបទាំងអស់ សូមលុបវិក្កយបត្រ");
  if (net < 0) throw new UserError("ការបញ្ចុះតម្លៃមិនអាចលើសតម្លៃទំនិញបានទេ");
  if (paid > total) throw new UserError("ប្រាក់ដែលបានបង់ {0} លើសតម្លៃវិក្កយបត្រ {1}", usd(paid), usd(total));
}

export async function addStock(c: PoolClient, materialId: number, delta: number) {
  const { rowCount } = await c.query("UPDATE materials SET qty = qty + $1 WHERE id = $2 AND NOT archived", [
    delta,
    materialId,
  ]);
  if (!rowCount) throw new UserError("រកមិនឃើញសម្ភារៈនេះ ឬវាត្រូវបានលុបហើយ");
}
