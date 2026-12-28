"use server";

import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { PoolClient } from "pg";
import { createSession, destroySession, requireAdmin, requireUser, type User } from "./auth";
import {
  addStock,
  applyChange,
  assertDatesOpen,
  audit,
  checkAction,
  checkInvoice,
  describe,
  diff,
  lockRecord,
  parseDate,
  parseFields,
  parseNumber,
  type Action,
} from "./changes";
import { assertOpen } from "./closing";
import { query, tx } from "./db";
import { guard, UserError, type ActionState } from "./errors";
import { fieldsFor, fieldsForNew, isEntity, type Entity, type Values } from "./fields";
import { day, num, today, usd } from "./format";
import { insertSample, removeSample } from "./sample";
import { hashPassword, verifyPassword } from "./password.mjs";

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const DUMMY_HASH = `${"00".repeat(16)}:${"00".repeat(64)}`;

function done(state: ActionState, to: string): ActionState {
  if (state.error) return state;
  revalidatePath("/", "layout");
  redirect(to);
}

// ---------- Accounts ----------

export async function login(_: ActionState, form: FormData): Promise<ActionState> {
  const state = await guard(async () => {
    const username = text(form, "username").toLowerCase();
    const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() ?? "";
    const key = `${ip}|${username}`;
    await query("DELETE FROM login_failures WHERE at < now() - interval '15 minutes'");
    const [{ n }] = await query("SELECT count(*) AS n FROM login_failures WHERE key = $1", [key]);
    if (n >= 8) throw new UserError("ព្យាយាមច្រើនដងពេក។ សូមរង់ចាំ 15 នាទី រួចសាកម្ដងទៀត");
    const [user] = await query("SELECT id, name, password_hash FROM users WHERE lower(username) = $1 AND active", [username]);
    const ok = await verifyPassword(String(form.get("password") ?? ""), user?.password_hash ?? DUMMY_HASH);
    if (!user || !ok) {
      await query("INSERT INTO login_failures (key) VALUES ($1)", [key]);
      throw new UserError("ឈ្មោះគណនី ឬពាក្យសម្ងាត់មិនត្រឹមត្រូវ");
    }
    await createSession(user.id);
    await tx((c) => audit(c, { id: user.id as number }, "ចូលប្រើប្រព័ន្ធ", "user", user.id, user.name));
  });
  return done(state, "/");
}

export async function logout() {
  await destroySession();
  redirect("/login");
}

function newPassword(form: FormData) {
  const password = String(form.get("password") ?? "");
  if (password.length < 8 || password.length > 200) throw new UserError("ពាក្យសម្ងាត់ត្រូវមានយ៉ាងតិច 8 តួ");
  return password;
}

export async function changeOwnPassword(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const state = await guard(async () => {
    const [row] = await query("SELECT password_hash FROM users WHERE id = $1", [user.id]);
    if (!(await verifyPassword(String(form.get("current") ?? ""), row.password_hash)))
      throw new UserError("ពាក្យសម្ងាត់បច្ចុប្បន្នមិនត្រឹមត្រូវ");
    const hash = await hashPassword(newPassword(form));
    await tx(async (c) => {
      await c.query("UPDATE users SET password_hash = $1 WHERE id = $2", [hash, user.id]);
      await c.query("DELETE FROM sessions WHERE user_id = $1", [user.id]);
    });
    await createSession(user.id);
  });
  return done(state, "/settings?saved=1");
}

export async function createUser(_: ActionState, form: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const state = await guard(async () => {
    const username = text(form, "username");
    const name = text(form, "name");
    const role = text(form, "role");
    if (!/^[a-zA-Z0-9._-]{3,40}$/.test(username))
      throw new UserError("ឈ្មោះគណនីត្រូវជាអក្សរឡាតាំង ឬលេខ 3 ទៅ 40 តួ ដោយគ្មានដកឃ្លា");
    if (!name) throw new UserError("សូមបំពេញឈ្មោះ");
    if (role !== "admin" && role !== "staff") throw new UserError("តួនាទីមិនត្រឹមត្រូវ");
    const hash = await hashPassword(newPassword(form));
    await tx(async (c) => {
      const { rows } = await c.query(
        "INSERT INTO users (username, name, role, password_hash) VALUES ($1,$2,$3,$4) RETURNING id",
        [username, name, role, hash],
      );
      await audit(c, admin, "បង្កើតអ្នកប្រើ", "user", rows[0].id, `${name} (${username})`);
    });
  });
  return done(state, "/users?saved=1");
}

export async function resetPassword(id: number, _: ActionState, form: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const state = await guard(async () => {
    const hash = await hashPassword(newPassword(form));
    await tx(async (c) => {
      const { rows } = await c.query("UPDATE users SET password_hash = $1 WHERE id = $2 AND NOT sample RETURNING name", [hash, id]);
      if (!rows[0]) throw new UserError("រកមិនឃើញអ្នកប្រើនេះ");
      await c.query("DELETE FROM sessions WHERE user_id = $1", [id]);
      await audit(c, admin, "ប្ដូរពាក្យសម្ងាត់", "user", id, rows[0].name);
    });
  });
  return done(state, id === admin.id ? "/login" : "/users?saved=1");
}

export async function toggleUser(id: number, _: ActionState): Promise<ActionState> {
  const admin = await requireAdmin();
  const state = await guard(async () => {
    if (id === admin.id) throw new UserError("អ្នកមិនអាចបិទគណនីខ្លួនឯងបានទេ");
    await tx(async (c) => {
      const { rows } = await c.query("UPDATE users SET active = NOT active WHERE id = $1 AND NOT sample RETURNING name, active", [id]);
      if (!rows[0]) throw new UserError("រកមិនឃើញអ្នកប្រើនេះ");
      await c.query("DELETE FROM sessions WHERE user_id = $1", [id]);
      await audit(c, admin, rows[0].active ? "បើកគណនី" : "បិទគណនី", "user", id, rows[0].name);
    });
  });
  return done(state, "/users?saved=1");
}

// ---------- Entering data (admin and staff) ----------

const CODES = {
  materials: ["material_code_seq", "MAT"],
  tools: ["tool_code_seq", "MC"],
  customers: ["customer_code_seq", "CUS"],
} as const;

async function nextCode(c: PoolClient, table: keyof typeof CODES): Promise<string> {
  const [seq, prefix] = CODES[table];
  for (;;) {
    const { rows } = await c.query("SELECT nextval($1) AS n", [seq]);
    const code = `${prefix}-${String(rows[0].n).padStart(4, "0")}`;
    const taken = await c.query(`SELECT 1 FROM ${table} WHERE lower(code) = lower($1)`, [code]);
    if (!taken.rowCount) return code;
  }
}

/** Invoice numbers have no gaps: a sale that fails gives its number back. */
async function nextInvoice(c: PoolClient): Promise<string> {
  await c.query("SELECT pg_advisory_xact_lock(727277)");
  const { rows } = await c.query("SELECT coalesce(max(substring(code FROM '^INV-([0-9]+)$')::int), 0) + 1 AS n FROM invoices");
  return `INV-${String(rows[0].n).padStart(5, "0")}`;
}

const CREATE = {
  material: { table: "materials", path: "/materials" },
  tool: { table: "tools", path: "/tools" },
  project: { table: "projects", path: "/projects" },
  customer: { table: "customers", path: "/customers" },
} as const;

export async function createRecord(entity: keyof typeof CREATE, _: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const target = CREATE[entity];
  if (!target) return guard(async () => { throw new UserError("ប្រភេទទិន្នន័យមិនត្រឹមត្រូវ"); });
  let id = 0;
  const state = await guard(async () => {
    const fields = fieldsForNew(entity);
    const values = parseFields(fields, form);
    await tx(async (c) => {
      if (target.table !== "projects") values.code ??= await nextCode(c, target.table);
      const keys = fields.map((f) => f.key);
      const { rows } = await c.query(
        `INSERT INTO ${target.table} (${keys.join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")}) RETURNING *`,
        keys.map((k) => values[k]),
      );
      id = rows[0].id;
      await audit(c, user, "បង្កើតថ្មី", entity, id, await describe(c, entity, rows[0]));
    });
  });
  return done(state, entity === "project" ? "/projects?saved=1" : `${target.path}/${id}?saved=1`);
}

function readSlipId(form: FormData) {
  const slip = text(form, "slip_id");
  if (!/^[0-9a-f-]{36}$/.test(slip)) throw new UserError("ទម្រង់មិនត្រឹមត្រូវ សូមបើកទំព័រនេះម្ដងទៀត");
  return slip;
}

/** The goods on a slip or invoice, always in the same order so that two slips cannot deadlock. */
function readLines(form: FormData) {
  const qtys = form.getAll("qty").map(String);
  const prices = form.getAll("unit_price").map(String);
  const lines = form
    .getAll("material_id")
    .map((v, i) => ({ id: Number(v), qty: qtys[i]?.trim() ?? "", price: prices[i]?.trim() ?? "" }))
    .filter((l) => l.id || l.qty);
  if (!lines.length) throw new UserError("សូមជ្រើសរើសសម្ភារៈយ៉ាងតិចមួយ");
  if (lines.some((l) => !Number.isInteger(l.id) || l.id < 1)) throw new UserError("មានជួរដែលមិនទាន់ជ្រើសរើសសម្ភារៈ");
  if (new Set(lines.map((l) => l.id)).size !== lines.length)
    throw new UserError("សម្ភារៈដដែលមានលើសពីមួយជួរ។ សូមបូកចំនួនបញ្ចូលគ្នា");
  return lines.sort((a, b) => a.id - b.id);
}

export async function saveSlip(type: "in" | "out", _: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  if (type !== "in" && type !== "out") return guard(async () => { throw new UserError("ប្រភេទប័ណ្ណមិនត្រឹមត្រូវ"); });
  const state = await guard(async () => {
    const shared = fieldsFor("movement", { type }).filter((f) => f.key !== "qty" && f.key !== "unit_price");
    const head = parseFields(shared, form);
    if (type === "out" && !head.person && !head.project_id) throw new UserError("សូមបំពេញអ្នកទទួល ឬជ្រើសរើសការដ្ឋាន");
    const slip = readSlipId(form);

    const lines = readLines(form);

    await tx(async (c) => {
      await assertOpen(c, String(head.date));
      for (const line of lines) {
        const m = (await c.query("SELECT code, name, unit, qty FROM materials WHERE id = $1 FOR UPDATE", [line.id])).rows[0];
        if (!m) throw new UserError("រកមិនឃើញសម្ភារៈ");
        const qty = parseNumber(line.qty, `${m.name}`, true);
        if (type === "out" && qty > m.qty)
          throw new UserError("{0} នៅសល់តែ {1} {2} មិនគ្រប់សម្រាប់បើកចេញ {3}", m.name, m.qty, m.unit, qty);
        const delta = type === "in" ? qty : -qty;
        const price = type === "in" && line.price ? parseNumber(line.price, "តម្លៃឯកតា") : null;
        await c.query(
          `INSERT INTO movements (slip_id, material_id, type, delta, unit_price, project_id, person, ref_no, date, note, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
          [slip, line.id, type, delta, price, head.project_id ?? null, head.person, head.ref_no, head.date, head.note, user.id],
        );
        await addStock(c, line.id, delta);
        const label = `${m.code} ${m.name} ${delta > 0 ? "+" : ""}${num(delta)} ${m.unit} (${day(String(head.date))})`;
        await audit(c, user, type === "in" ? "ទទួលចូល" : "បើកចេញ", "material", line.id, label, { person: head.person, ref_no: head.ref_no });
      }
    });
  });
  return done(state, "/movements?saved=1");
}

/** A sale: takes the goods out of stock, and records the first payment if there is one. */
export async function saveInvoice(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  let id = 0;
  const state = await guard(async () => {
    const head = parseFields(fieldsFor("invoice"), form);
    const slip = readSlipId(form);
    const lines = readLines(form);
    const paid = text(form, "paid") ? parseNumber(text(form, "paid"), "ប្រាក់បានបង់", false, 2) : 0;
    const method = text(form, "method") === "bank" ? "bank" : "cash";
    const newName = text(form, "new_customer");
    if (newName.length > 200 || text(form, "new_phone").length > 50) throw new UserError("«{0}» វែងពេក", "ឈ្មោះអតិថិជន");

    await tx(async (c) => {
      await assertOpen(c, String(head.date));
      if (newName) {
        const { rows } = await c.query("INSERT INTO customers (code, name, phone) VALUES ($1,$2,$3) RETURNING *", [
          await nextCode(c, "customers"), newName, text(form, "new_phone") || null,
        ]);
        head.customer_id = rows[0].id;
        await audit(c, user, "បង្កើតថ្មី", "customer", rows[0].id, await describe(c, "customer", rows[0]));
      }
      const customer = head.customer_id
        ? (await c.query("SELECT name FROM customers WHERE id = $1 AND NOT archived", [head.customer_id])).rows[0]
        : null;
      if (head.customer_id && !customer) throw new UserError("រកមិនឃើញអតិថិជននេះ");
      const code = await nextInvoice(c);
      const { rows } = await c.query(
        `INSERT INTO invoices (slip_id, code, customer_id, date, due_date, discount, vat_rate, note, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
        [slip, code, head.customer_id, head.date, head.due_date, head.discount, head.vat_rate, head.note, user.id],
      );
      id = rows[0].id;
      for (const line of lines) {
        const m = (
          await c.query(
            `SELECT name, unit, qty, coalesce(cost_price, (SELECT unit_price FROM movements WHERE material_id = m.id AND type = 'in' AND NOT voided AND unit_price IS NOT NULL ORDER BY date DESC, id DESC LIMIT 1)) AS cost
             FROM materials m WHERE id = $1 FOR UPDATE`,
            [line.id],
          )
        ).rows[0];
        if (!m) throw new UserError("រកមិនឃើញសម្ភារៈ");
        const qty = parseNumber(line.qty, m.name, true);
        if (!line.price) throw new UserError("សូមបំពេញ «{0}»", "តម្លៃលក់");
        if (qty > m.qty) throw new UserError("{0} នៅសល់តែ {1} {2} មិនគ្រប់សម្រាប់បើកចេញ {3}", m.name, m.qty, m.unit, qty);
        await c.query(
          `INSERT INTO movements (slip_id, material_id, type, delta, unit_price, unit_cost, person, ref_no, date, created_by, invoice_id)
           VALUES ($1,$2,'out',$3,$4,$5,$6,$7,$8,$9,$10)`,
          [slip, line.id, -qty, parseNumber(line.price, "តម្លៃលក់"), m.cost, customer?.name ?? null, code, head.date, user.id, id],
        );
        await addStock(c, line.id, -qty);
      }
      if (paid) {
        await c.query(
          "INSERT INTO cash (slip_id, kind, invoice_id, date, amount, method, party, ref_no, created_by) VALUES ($1,'income',$2,$3,$4,$5,$6,$7,$8)",
          [slip, id, head.date, paid, method, customer?.name ?? null, code, user.id],
        );
      }
      await checkInvoice(c, id);
      await audit(c, user, "លក់ទំនិញ", "invoice", id, await describe(c, "invoice", rows[0]), paid ? { note: usd(paid) } : {});
    });
  });
  return done(state, `/invoices/${id}?saved=1`);
}

/** Money in or out. With an invoice it is the customer paying that invoice. */
export async function saveCash(kind: "income" | "expense" | "purchase", invoiceId: number | null, _: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  if (!["income", "expense", "purchase"].includes(kind)) return guard(async () => { throw new UserError("ប្រភេទទិន្នន័យមិនត្រឹមត្រូវ"); });
  const state = await guard(async () => {
    const v = parseFields(fieldsFor("cash", { invoice_id: invoiceId }), form);
    const slip = readSlipId(form);
    await tx(async (c) => {
      await assertOpen(c, String(v.date));
      if (invoiceId) {
        const invoice = await lockRecord(c, "invoice", invoiceId);
        v.ref_no ??= invoice.code;
        v.party = (await c.query("SELECT name FROM customers WHERE id = $1", [invoice.customer_id])).rows[0]?.name ?? null;
      }
      const { rows } = await c.query(
        `INSERT INTO cash (slip_id, kind, invoice_id, date, amount, category, method, party, ref_no, note, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
        [slip, invoiceId ? "income" : kind, invoiceId, v.date, v.amount, v.category ?? null, v.method, v.party, v.ref_no, v.note, user.id],
      );
      await checkInvoice(c, invoiceId);
      const action = invoiceId ? "ទទួលប្រាក់ពីអតិថិជន" : { income: "កត់ត្រាចំណូល", expense: "កត់ត្រាចំណាយ", purchase: "បង់ប្រាក់ទិញទំនិញ" }[kind];
      await audit(c, user, action, invoiceId ? "invoice" : "cash", invoiceId ?? rows[0].id, await describe(c, "cash", rows[0]));
    });
  });
  return done(state, invoiceId ? `/invoices/${invoiceId}?saved=1` : "/cash?saved=1");
}

/** Stock count: the admin enters what is really on the shelf and the difference is recorded. */
export async function countStock(id: number, _: ActionState, form: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const state = await guard(async () => {
    const raw = text(form, "counted");
    if (!raw) throw new UserError("សូមបំពេញចំនួនដែលរាប់បាន");
    const counted = parseNumber(raw, "ចំនួនដែលរាប់បាន");
    await tx(async (c) => {
      await assertOpen(c, today());
      const row = await lockRecord(c, "material", id);
      const delta = Math.round((counted - row.qty) * 1000) / 1000;
      if (delta === 0) throw new UserError("ចំនួនដែលរាប់បាន ស្មើនឹងចំនួនក្នុងប្រព័ន្ធ មិនចាំបាច់កែទេ");
      await c.query(
        `INSERT INTO movements (slip_id, material_id, type, delta, date, note, created_by)
         VALUES (gen_random_uuid(), $1, 'adjust', $2, $3, $4, $5)`,
        [id, delta, today(), text(form, "note") || null, admin.id],
      );
      await addStock(c, id, delta);
      await audit(c, admin, "រាប់ស្តុក", "material", id, await describe(c, "material", row), {
        before: { qty: row.qty },
        changes: { qty: counted },
      });
    });
  });
  return done(state, `/materials/${id}?saved=1`);
}

export async function checkoutTools(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const state = await guard(async () => {
    const v = parseFields(fieldsFor("loan"), form);
    const ids = [...new Set(form.getAll("tool_id").filter(Boolean).map(Number))].sort((a, b) => a - b);
    if (!ids.length || !ids.every(Number.isInteger)) throw new UserError("សូមជ្រើសរើសគ្រឿងម៉ូទ័រយ៉ាងតិចមួយ");
    await tx(async (c) => {
      for (const id of ids) {
        const { rowCount } = await c.query(
          "UPDATE tools SET status = 'out' WHERE id = $1 AND status = 'available' AND NOT archived",
          [id],
        );
        if (!rowCount) {
          const t = (await c.query("SELECT code, name FROM tools WHERE id = $1", [id])).rows[0];
          throw new UserError("{0} មិននៅក្នុងឃ្លាំង ឬមិនអាចប្រើបានទេ", t ? `${t.code} ${t.name}` : "គ្រឿងម៉ូទ័រ");
        }
        const { rows } = await c.query(
          `INSERT INTO loans (tool_id, borrower, phone, project_id, out_date, due_date, note, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
          [id, v.borrower, v.phone, v.project_id, v.out_date, v.due_date, v.note, user.id],
        );
        await audit(c, user, "បើកគ្រឿងម៉ូទ័រចេញ", "loan", rows[0].id, await describe(c, "loan", rows[0]));
      }
    });
  });
  return done(state, "/loans?saved=1");
}

export async function returnTool(loanId: number, _: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const state = await guard(async () => {
    const date = parseDate(text(form, "returned_date"), "ថ្ងៃប្រគល់វិញ", true);
    const condition = text(form, "return_condition");
    const status = { good: "available", damaged: "repair", lost: "lost" }[condition];
    if (!status) throw new UserError("សូមជ្រើសរើសស្ថានភាពគ្រឿងម៉ូទ័រ");
    await tx(async (c) => {
      const loan = await lockRecord(c, "loan", loanId);
      if (loan.returned_date) throw new UserError("គ្រឿងម៉ូទ័រនេះបានប្រគល់វិញរួចហើយ");
      await c.query(
        "UPDATE loans SET returned_date = $1, return_condition = $2, return_note = $3, returned_by = $4 WHERE id = $5",
        [date, condition, text(form, "return_note") || null, user.id, loanId],
      );
      await c.query("UPDATE tools SET status = $1 WHERE id = $2", [status, loan.tool_id]);
      await audit(c, user, "ទទួលគ្រឿងម៉ូទ័រវិញ", "loan", loanId, await describe(c, "loan", loan), { condition });
    });
  });
  return done(state, `/loans/${loanId}?saved=1`);
}

export async function setToolStatus(id: number, _: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const state = await guard(async () => {
    const status = text(form, "status");
    const label = { available: "ជួសជុលរួច ត្រឡប់ចូលឃ្លាំង", repair: "ដាក់ជួសជុល", lost: "បាត់ / ឈប់ប្រើ" }[status];
    if (!label) throw new UserError("ស្ថានភាពមិនត្រឹមត្រូវ");
    await tx(async (c) => {
      const row = await lockRecord(c, "tool", id);
      if (row.status === "out") throw new UserError("គ្រឿងម៉ូទ័រនេះកំពុងប្រើក្រៅឃ្លាំង។ សូមកត់ត្រាការប្រគល់វិញជាមុនសិន");
      if (row.status === status) throw new UserError("គ្រឿងម៉ូទ័រនេះមានស្ថានភាពនេះរួចហើយ");
      // Writing a machine off, or bringing it back, is the manager's call.
      if (user.role !== "admin" && (status === "lost" || row.status === "lost"))
        throw new UserError("មានតែអ្នកគ្រប់គ្រងឃ្លាំងទេ ដែលអាចធ្វើការផ្លាស់ប្ដូរនេះបាន");
      await c.query("UPDATE tools SET status = $1 WHERE id = $2", [status, id]);
      await audit(c, user, label, "tool", id, await describe(c, "tool", row), { note: text(form, "note") });
    });
  });
  return done(state, `/tools/${id}?saved=1`);
}

// ---------- Corrections: admin applies at once, staff files a request ----------

const HOME: Record<Entity, string> = {
  material: "/materials",
  movement: "/movements",
  tool: "/tools",
  loan: "/loans",
  project: "/projects",
  customer: "/customers",
  invoice: "/invoices",
  cash: "/cash",
};

const ACTIONS: Action[] = ["update", "delete", "undo_return"];

export async function submitChange(
  entity: Entity,
  id: number,
  action: Action,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  if (!isEntity(entity) || !ACTIONS.includes(action)) return guard(async () => { throw new UserError("សំណើមិនត្រឹមត្រូវ"); });
  let invoice: number | null = null;
  const state = await guard(() =>
    tx(async (c) => {
      const row = await lockRecord(c, entity, id);
      if (entity === "movement" || entity === "cash") invoice = row.invoice_id;
      checkAction(entity, row, action);
      let before: Values = {};
      let changes: Values = {};
      if (action === "update") {
        ({ before, changes } = diff(entity, row, parseFields(fieldsFor(entity, row), form)));
        if (!Object.keys(changes).length) throw new UserError("អ្នកមិនទាន់បានកែអ្វីទេ");
      }
      const label = await describe(c, entity, row);
      if (user.role === "admin") {
        await applyChange(c, user, entity, row, action, changes);
        await audit(c, user, { update: "កែប្រែ", delete: "លុប", undo_return: "លុបការប្រគល់វិញ" }[action], entity, id, label, {
          before,
          changes,
        });
        return;
      }
      await assertDatesOpen(c, entity, row, changes);
      const reason = text(form, "reason");
      if (!reason) throw new UserError("សូមសរសេរមូលហេតុ ដើម្បីឱ្យអ្នកគ្រប់គ្រងពិនិត្យ");
      if (reason.length > 1000) throw new UserError("មូលហេតុវែងពេក");
      await c.query(
        `INSERT INTO change_requests (entity, entity_id, label, action, before, changes, reason, requested_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [entity, id, label, action, before, changes, reason, user.id],
      );
      await audit(c, user, "ផ្ញើសំណើសុំកែ", entity, id, label, { before, changes, reason });
    }),
  );
  if (user.role !== "admin") return done(state, "/requests?sent=1");
  if (invoice) return done(state, `/invoices/${invoice}?saved=1`);
  const gone = action === "delete" || entity === "project" || entity === "movement" || entity === "cash";
  return done(state, `${HOME[entity]}${gone ? "" : `/${id}`}?saved=1`);
}

export async function reviewRequest(id: number, _: ActionState, form: FormData): Promise<ActionState> {
  const admin: User = await requireAdmin();
  const decision = text(form, "decision");
  if (decision !== "approved" && decision !== "rejected") return guard(async () => { throw new UserError("សូមជ្រើសរើសអនុម័ត ឬបដិសេធ"); });
  const state = await guard(() =>
    tx(async (c) => {
      const r = (await c.query("SELECT * FROM change_requests WHERE id = $1 FOR UPDATE", [id])).rows[0];
      if (!r || r.status !== "pending") throw new UserError("សំណើនេះត្រូវបានដោះស្រាយរួចហើយ");
      if (decision === "approved") {
        const row = await lockRecord(c, r.entity, r.entity_id);
        const stale = Object.keys(r.before).some((k) => (row[k] ?? null) !== r.before[k]);
        if (stale) throw new UserError("ទិន្នន័យនេះត្រូវបានកែក្រោយពេលស្នើ។ សូមបដិសេធ រួចឱ្យស្នើម្ដងទៀត");
        await applyChange(c, admin, r.entity, row, r.action, r.changes);
      }
      await c.query(
        "UPDATE change_requests SET status = $1, reviewed_by = $2, reviewed_at = now(), review_note = $3 WHERE id = $4",
        [decision, admin.id, text(form, "review_note") || null, id],
      );
      await audit(c, admin, decision === "approved" ? "អនុម័តសំណើ" : "បដិសេធសំណើ", r.entity, r.entity_id, r.label, {
        before: r.before,
        changes: r.changes,
        reason: r.reason,
      });
    }),
  );
  return done(state, "/requests?saved=1");
}

export async function cancelRequest(id: number, _: ActionState): Promise<ActionState> {
  const user = await requireUser();
  const state = await guard(async () => {
    await tx(async (c) => {
      const { rows } = await c.query(
        "UPDATE change_requests SET status = 'cancelled' WHERE id = $1 AND requested_by = $2 AND status = 'pending' RETURNING entity, entity_id, label",
        [id, user.id],
      );
      if (!rows[0]) throw new UserError("សំណើនេះមិនអាចបោះបង់បានទេ");
      await audit(c, user, "បោះបង់សំណើ", rows[0].entity, rows[0].entity_id, rows[0].label);
    });
  });
  return done(state, "/requests?saved=1");
}

// ---------- Closing the books and business details (admin) ----------

export async function closeBooks(from: string, to: string, back: string, _: ActionState, form: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const state = await guard(async () => {
    parseDate(from, "ថ្ងៃចាប់ផ្ដើម", true);
    parseDate(to, "ថ្ងៃបញ្ចប់", true);
    if (from > to) throw new UserError("ថ្ងៃចាប់ផ្ដើម មិនអាចក្រោយថ្ងៃបញ្ចប់បានទេ");
    await tx(async (c) => {
      await c.query("SELECT pg_advisory_xact_lock(727275)");
      const { rows } = await c.query(
        `SELECT count(*) AS n FROM change_requests r
         LEFT JOIN movements v ON r.entity = 'movement' AND v.id = r.entity_id
         LEFT JOIN invoices i ON r.entity = 'invoice' AND i.id = r.entity_id
         LEFT JOIN cash m ON r.entity = 'cash' AND m.id = r.entity_id
         WHERE r.status = 'pending' AND coalesce(v.date, i.date, m.date) <= $1`,
        [to],
      );
      if (rows[0].n) throw new UserError("មានសំណើសុំកែ {0} កំពុងរង់ចាំ។ សូមអនុម័ត ឬបដិសេធជាមុនសិន", rows[0].n);
      const closing = await c.query("INSERT INTO closings (from_date, to_date, note, closed_by) VALUES ($1,$2,$3,$4) RETURNING id", [
        from,
        to,
        text(form, "note") || null,
        admin.id,
      ]);
      await audit(c, admin, "បិទបញ្ជី", "closing", closing.rows[0].id, `${day(from)} – ${day(to)}`);
    });
  });
  return done(state, `/closing?${new URLSearchParams([...new URLSearchParams(back), ["saved", "1"]])}`);
}

/** Only the latest closing can be undone, so the closed dates never have a hole in them. */
export async function reopenBooks(id: number, _: ActionState): Promise<ActionState> {
  const admin = await requireAdmin();
  const state = await guard(() =>
    tx(async (c) => {
      await c.query("SELECT pg_advisory_xact_lock(727275)");
      const { rows } = await c.query(
        "DELETE FROM closings WHERE id = $1 AND id = (SELECT id FROM closings WHERE NOT sample ORDER BY to_date DESC, id DESC LIMIT 1) RETURNING from_date, to_date",
        [id],
      );
      if (!rows[0]) throw new UserError("អាចបើកវិញបានតែបញ្ជីដែលបិទចុងក្រោយប៉ុណ្ណោះ");
      await audit(c, admin, "បើកបញ្ជីវិញ", "closing", id, `${day(rows[0].from_date)} – ${day(rows[0].to_date)}`);
    }),
  );
  return done(state, "/closing?saved=1");
}

export async function saveBusiness(_: ActionState, form: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const state = await guard(async () => {
    const name = text(form, "business_name");
    if (!name || name.length > 120) throw new UserError("សូមបំពេញឈ្មោះអាជីវកម្ម (មិនលើស 120 តួ)");
    await tx(async (c) => {
      const rest = ["warehouse_name", "address", "phone", "email", "tax_id"];
      await c.query(
        "UPDATE settings SET business_name = $1, warehouse_name = $2, address = $3, phone = $4, email = $5, tax_id = $6",
        [name, ...rest.map((key) => text(form, key).slice(0, 300) || null)],
      );
      await audit(c, admin, "កែព័ត៌មានអាជីវកម្ម", "settings", null, name);
    });
  });
  return done(state, "/settings?saved=1");
}

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** The browser has already shrunk the picture and turned it into a PNG; anything else is refused. */
export async function saveLogo(form: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const state = await guard(async () => {
    const file = form.get("logo");
    let logo: Buffer | null = null;
    if (file instanceof File) {
      if (file.size > 900_000) throw new UserError("រូបភាពធំពេក");
      logo = Buffer.from(await file.arrayBuffer());
      if (!logo.subarray(0, 8).equals(PNG)) throw new UserError("ឯកសារនេះមិនមែនជារូបភាពទេ");
    }
    await tx(async (c) => {
      await c.query("UPDATE settings SET logo = $1, logo_version = logo_version + 1", [logo]);
      await audit(c, admin, logo ? "ប្ដូរ Logo" : "លុប Logo", "settings", null, "Logo");
    });
  });
  if (!state.error) revalidatePath("/", "layout");
  return state;
}

// ---------- Pictures, language and sample data ----------

const JPEG = Buffer.from([0xff, 0xd8, 0xff]);

/** Anyone may upload; putting the picture on an existing record still goes through submitChange. */
export async function uploadPhoto(form: FormData): Promise<ActionState & { id?: number }> {
  const user = await requireUser();
  let id: number | undefined;
  const state = await guard(async () => {
    const [full, thumb] = await Promise.all(
      ["full", "thumb"].map(async (key) => {
        const file = form.get(key);
        if (!(file instanceof File) || file.size > 700_000) throw new UserError("រូបភាពធំពេក");
        const data = Buffer.from(await file.arrayBuffer());
        if (!data.subarray(0, 3).equals(JPEG)) throw new UserError("ឯកសារនេះមិនមែនជារូបភាពទេ");
        return data;
      }),
    );
    const [row] = await query(
      "INSERT INTO photos (type, full_size, thumb, created_by) VALUES ('image/jpeg', $1, $2, $3) RETURNING id",
      [full, thumb, user.id],
    );
    id = row.id;
  });
  return { ...state, id };
}

export async function setLang(lang: string) {
  (await cookies()).set("lang", lang === "en" ? "en" : "km", { path: "/", maxAge: 31536000, sameSite: "lax" });
  revalidatePath("/", "layout"); // pages fetched ahead are still in the old language
}

export async function addSampleData(_: ActionState): Promise<ActionState> {
  const admin = await requireAdmin();
  const state = await guard(() =>
    tx(async (c) => {
      if (!(await insertSample(c, admin))) throw new UserError("ទិន្នន័យគំរូមានរួចហើយ");
      await audit(c, admin, "បញ្ចូលទិន្នន័យគំរូ", "settings", null, "");
    }),
  );
  return done(state, "/?saved=1");
}

export async function deleteSampleData(_: ActionState): Promise<ActionState> {
  const admin = await requireAdmin();
  const state = await guard(() =>
    tx(async (c) => {
      await removeSample(c);
      await audit(c, admin, "លុបទិន្នន័យគំរូ", "settings", null, "");
    }),
  );
  return done(state, "/?saved=1");
}
