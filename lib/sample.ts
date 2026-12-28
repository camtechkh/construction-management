import "server-only";
import type { PoolClient } from "pg";
import type { User } from "./auth";
import { day, num, today, usd } from "./format";
import { drawing } from "./sample-art";

const ago = (days: number) => {
  const d = new Date(`${today()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
};
const cents = (n: number) => Math.round(n * 100) / 100;
const at = (date: string, hour = 9) => {
  const moment = new Date(`${date}T${String(hour).padStart(2, "0")}:15:00+07:00`);
  return moment < new Date() ? moment : new Date();
};

/** Inserts all rows in one statement and returns their ids in order. */
async function insertMany(c: PoolClient, table: string, columns: string[], rows: unknown[][]): Promise<number[]> {
  const values: unknown[] = [];
  const tuples = rows.map((row) => `(${row.map((v) => `$${values.push(v)}`).join(",")}, true)`);
  const { rows: out } = await c.query(`INSERT INTO ${table} (${columns.join(", ")}, sample) VALUES ${tuples.join(",")} RETURNING id`, values);
  return out.map((r) => r.id);
}

// art, code, name, category, brand, spec, unit, cost, sale, minimum, supplier, origin, shelf
type Material = [string, string, string, string, string, string, string, number, number, number, string, string, string];
const MATERIALS: Material[] = [
  ["cement", "DEMO-M01", "ស៊ីម៉ងត៍", "ស៊ីម៉ងត៍ និងបេតុង", "K-Cement", "50kg", "បាវ", 4.8, 5.5, 100, "ដេប៉ូ ស៊ីម៉ងត៍ រុងរឿង", "កម្ពុជា", "A1"],
  ["rebar", "DEMO-M02", "ដែកសរសៃ 10mm", "ដែក", "Hoa Phat", "10mm x 11.7m", "ដើម", 4.6, 5.4, 150, "ហាងដែក សុខហេង", "វៀតណាម", "B1"],
  ["rebar", "DEMO-M03", "ដែកសរសៃ 12mm", "ដែក", "Hoa Phat", "12mm x 11.7m", "ដើម", 6.7, 7.8, 150, "ហាងដែក សុខហេង", "វៀតណាម", "B2"],
  ["sand", "DEMO-M04", "ខ្សាច់លាងស្អាត", "ខ្សាច់ និងថ្ម", "", "លាយបេតុង", "m³", 9, 12, 20, "ដេប៉ូខ្សាច់ មេគង្គ", "កម្ពុជា", "ទីធ្លា 1"],
  ["sand", "DEMO-M05", "ថ្ម 1x2", "ខ្សាច់ និងថ្ម", "", "1x2 cm", "m³", 14, 18, 20, "ដេប៉ូខ្សាច់ មេគង្គ", "កម្ពុជា", "ទីធ្លា 2"],
  ["brick", "DEMO-M06", "ឥដ្ឋប្រហោង", "ឥដ្ឋ", "", "ប្រហោង 6", "ដុំ", 0.07, 0.09, 3000, "ឡឥដ្ឋ កណ្ដាល", "កម្ពុជា", "ទីធ្លា 3"],
  ["pipe", "DEMO-M07", "ទុយោទឹក PVC", "ទឹក", "SCG", "Ø27mm x 4m", "ដើម", 1.9, 2.6, 60, "ហាងទឹកភ្លើង លីហួរ", "ថៃ", "C1"],
  ["wire", "DEMO-M08", "ខ្សែភ្លើង", "អគ្គិសនី", "Thai Yazaki", "2x2.5mm² / 100m", "ដុំ", 42, 52, 10, "ហាងទឹកភ្លើង លីហួរ", "ថៃ", "C2"],
  ["paint", "DEMO-M09", "ថ្នាំលាបជញ្ជាំង", "ថ្នាំលាប", "Nippon", "18L ពណ៌ស", "ធុង", 38, 47, 12, "ហាងថ្នាំលាប ម៉េងលី", "ម៉ាឡេស៊ី", "D1"],
  ["nail", "DEMO-M10", "ដែកគោល", "គ្រឿងបង្គុំ", "", "7cm", "គីឡូ", 1.05, 1.5, 25, "ហាងដែក សុខហេង", "ចិន", "D2"],
  ["roof", "DEMO-M11", "ស័ង្កសីដំបូល", "ដំបូល", "BlueScope", "0.4mm x 1m", "ម៉ែត្រ", 4.2, 5.6, 100, "ហាងដែក សុខហេង", "វៀតណាម", "B4"],
  ["tile", "DEMO-M12", "ការ៉ូក្រាលឥដ្ឋ", "ការ៉ូ", "Prime", "60x60cm", "m²", 6.5, 9, 80, "ហាងការ៉ូ វណ្ណៈ", "វៀតណាម", "E1"],
];

// art, code, name, category, brand, model, serial, shelf, status
type Tool = [string, string, string, string, string, string, string, string, string];
const TOOLS: Tool[] = [
  ["mixer", "DEMO-T01", "ម៉ាស៊ីនលាយបេតុង", "គ្រឿងចក្រធុនធ្ងន់", "Honda", "GX160 350L", "HX160-88121", "ឃ្លាំង 2", "out"],
  ["mixer", "DEMO-T02", "ម៉ាស៊ីនលាយបេតុង", "គ្រឿងចក្រធុនធ្ងន់", "Honda", "GX160 350L", "HX160-88122", "ឃ្លាំង 2", "available"],
  ["generator", "DEMO-T03", "ម៉ាស៊ីនភ្លើង 5kW", "ម៉ាស៊ីនភ្លើង", "Denyo", "DA-5000", "DN-50417", "ឃ្លាំង 2", "out"],
  ["compactor", "DEMO-T04", "ម៉ាស៊ីនបុកដី", "គ្រឿងចក្រធុនធ្ងន់", "Mikasa", "MT-55", "MK-90233", "ឃ្លាំង 2", "repair"],
  ["drill", "DEMO-T05", "ម៉ាស៊ីនខួង", "ឧបករណ៍ដៃ", "Makita", "HR2470", "MA-23071", "ទូ 1", "out"],
  ["drill", "DEMO-T06", "ម៉ាស៊ីនខួង", "ឧបករណ៍ដៃ", "Makita", "HR2470", "MA-23072", "ទូ 1", "available"],
  ["grinder", "DEMO-T07", "ម៉ាស៊ីនកាត់ដែក", "ឧបករណ៍ដៃ", "Bosch", "GWS 900-100", "BS-77310", "ទូ 2", "available"],
  ["pump", "DEMO-T08", "ម៉ាស៊ីនបូមទឹក", "ម៉ាស៊ីនបូម", "Tsurumi", "HS2.4S", "TS-14402", "ទូ 3", "lost"],
];

const PROJECTS = [
  ["អគារពាណិជ្ជកម្ម 8 ជាន់ (គំរូ)", "ផ្លូវ 271, ភ្នំពេញ", "ចាក់បេតុងជាន់ទី 4"],
  ["បុរី 25 ខ្នង (គំរូ)", "តាខ្មៅ, កណ្ដាល", "ជំហានគ្រឹះ"],
  ["សាលារៀន 2 ជាន់ (គំរូ)", "កំពង់ស្ពឺ", "ជិតបញ្ចប់"],
];

// material index, days ago, quantity (minus = issued, with project index)
const MOVES: [number, number, number, number?][] = [
  [0, 58, 600], [1, 58, 500], [2, 56, 400], [3, 56, 80], [4, 56, 60], [5, 54, 12000], [6, 50, 180], [7, 50, 24],
  [8, 48, 30], [9, 48, 80], [10, 45, 350], [11, 45, 240],
  [0, 42, -150, 0], [1, 42, -120, 0], [3, 40, -22, 1], [5, 38, -4000, 1], [2, 36, -90, 0], [4, 34, -18, 1],
  [0, 30, 300], [0, 27, -200, 1], [6, 25, -60, 2], [7, 24, -6, 2], [8, 22, -12, 2], [9, 20, -30, 0],
  [10, 18, -260, 2], [11, 16, -110, 2], [1, 14, -170, 1], [5, 12, 5000], [0, 10, -180, 0], [3, 9, 30],
  [2, 7, -110, 1], [7, 6, -11, 0], [5, 5, -3500, 1], [8, 4, -8, 2], [9, 3, -28, 1], [0, 2, -130, 0],
  [6, 2, -40, 0], [4, 1, -15, 0], [0, 1, 200], [11, 0, -40, 2], [1, 0, -60, 0],
];

// tool index, borrower, phone, project index, days out, days due, days returned, condition
type Loan = [number, string, string, number, number, number, number | null, string | null];
const LOANS: Loan[] = [
  [1, "មេការ វិបុល", "012 555 101", 1, 40, 30, 31, "good"],
  [3, "ជាង សំណាង", "012 555 102", 0, 35, 25, 22, "damaged"],
  [7, "ជាង ពិសី", "012 555 103", 2, 33, 20, 18, "lost"],
  [5, "ជាង ដារ៉ា", "012 555 104", 0, 21, 14, 15, "good"],
  [6, "មេការ វិបុល", "012 555 101", 1, 13, 8, 9, "good"],
  [0, "មេការ វិបុល", "012 555 101", 1, 12, -5, null, null],
  [2, "ជាង សំណាង", "012 555 102", 0, 15, 3, null, null],
  [4, "ជាង ដារ៉ា", "012 555 104", 2, 6, -2, null, null],
];

const CUSTOMERS = [
  ["DEMO-C01", "ក្រុមហ៊ុន សំណង់ អង្គរ", "012 555 201", "ផ្លូវ 271 ភ្នំពេញ", "K001-000000001"],
  ["DEMO-C02", "លោក ចាន់ វិសាល", "012 555 202", "ខណ្ឌ សែនសុខ ភ្នំពេញ", null],
  ["DEMO-C03", "ហាងគ្រឿងសំណង់ ដារា", "012 555 203", "តាខ្មៅ កណ្ដាល", null],
  ["DEMO-C04", "អ្នកស្រី ស្រីមុំ", "012 555 204", "កំពង់ស្ពឺ", null],
];

type Sale = { customer: number | null; days: number; due?: number; discount?: number; vat?: number; lines: [number, number][]; paid: [number, number | "rest"][] };
const SALES: Sale[] = [
  { customer: 0, days: 24, due: 10, vat: 10, lines: [[0, 60], [2, 40]], paid: [[24, 300], [12, "rest"]] },
  { customer: 1, days: 19, discount: 5, lines: [[8, 2], [11, 20]], paid: [[19, "rest"]] },
  { customer: null, days: 13, lines: [[6, 10], [9, 3]], paid: [[13, "rest"]] },
  { customer: 2, days: 9, due: -5, lines: [[0, 80], [5, 1500]], paid: [[9, 250]] },
  { customer: 3, days: 5, lines: [[10, 40]], paid: [[5, "rest"]] },
  { customer: 0, days: 3, due: -12, vat: 10, lines: [[2, 60], [3, 10]], paid: [] },
  { customer: null, days: 1, lines: [[0, 10], [9, 2]], paid: [[1, "rest"]] },
  { customer: 1, days: 0, discount: 2, lines: [[11, 15], [6, 8]], paid: [[0, "rest"]] },
];

// kind, days ago, amount, category, method, party
const CASH: [string, number, number, string, string, string | null][] = [
  ["purchase", 29, 1440, "ទិញទំនិញ", "bank", "ដេប៉ូ ស៊ីម៉ងត៍ រុងរឿង"],
  ["expense", 28, 180, "ជួលទីតាំង", "bank", "ម្ចាស់ឃ្លាំង"],
  ["expense", 20, 45, "ទឹក ភ្លើង និងអ៊ីនធឺណិត", "cash", null],
  ["income", 15, 60, "លក់សំបកបាវ និងដែកអេតចាយ", "cash", "ឈ្មួញអេតចាយ"],
  ["expense", 11, 35, "ដឹកជញ្ជូន", "cash", "រថយន្តដឹក សុផល"],
  ["expense", 6, 28.5, "ប្រេងឥន្ធនៈ", "cash", null],
  ["expense", 2, 120, "ប្រាក់ខែបុគ្គលិក", "cash", "កម្មករលើកដាក់"],
];

/** Returns false, and adds nothing, when the sample data is already there. */
export async function insertSample(c: PoolClient, admin: User) {
  await c.query("SELECT pg_advisory_xact_lock(727276)");
  if ((await c.query("SELECT 1 FROM users WHERE sample")).rowCount) return false;

  // The sample staff member can never sign in: the account is closed and has no valid password.
  const [staff] = await insertMany(c, "users", ["username", "name", "role", "password_hash", "active"], [
    ["demo.staff", "សុខា (គំរូ)", "staff", "", false],
  ]);
  // A site kept from an earlier round of sample data, because real records use it, is used again.
  const projects: number[] = [];
  for (const p of PROJECTS) {
    const { rows } = await c.query("SELECT id FROM projects WHERE lower(name) = lower($1) AND NOT archived", [p[0]]);
    projects.push(rows[0]?.id ?? (await insertMany(c, "projects", ["name", "location", "note", "created_at"], [[...p, at(ago(60))]]))[0]);
  }

  const arts = [...new Set([...MATERIALS, ...TOOLS].map((x) => x[0]))];
  const photoIds = await insertMany(c, "photos", ["type", "full_size", "thumb"], arts.map((a) => ["image/svg+xml", drawing(a), drawing(a)]));
  const photo = (art: string) => photoIds[arts.indexOf(art)];

  const stock = MATERIALS.map((_, i) => MOVES.filter((m) => m[0] === i).reduce((n, m) => n + m[2], 0)
    - SALES.flatMap((s) => s.lines).filter(([m]) => m === i).reduce((n, [, qty]) => n + qty, 0));
  const materials = await insertMany(
    c,
    "materials",
    ["photo_id", "code", "name", "category", "brand", "spec", "unit", "cost_price", "sale_price", "min_qty", "supplier", "origin", "location", "barcode", "note", "qty", "created_at"],
    MATERIALS.map(([art, ...m], i) => [photo(art), ...m.map((v) => v || null), `88470010${String(i + 1).padStart(5, "0")}`, "ទំនិញគំរូ សម្រាប់មើលជាឧទាហរណ៍", stock[i], at(ago(60 - i), 8)]),
  );
  const tools = await insertMany(
    c,
    "tools",
    ["photo_id", "code", "name", "category", "brand", "model", "serial_no", "location", "status", "note", "created_at"],
    TOOLS.map(([art, ...t], i) => [photo(art), ...t, "គ្រឿងម៉ូទ័រគំរូ", at(ago(60 - i), 10)]),
  );

  const log: unknown[][] = [];
  const note = (days: number, hour: number, user: number, action: string, entity: string, id: number, label: string, detail: object = {}) =>
    log.push([user, action, entity, id, label, detail, at(ago(days), hour)]);
  MATERIALS.forEach((m, i) => note(60 - i, 8, staff, "បង្កើតថ្មី", "material", materials[i], `${m[1]} ${m[2]}`));
  TOOLS.forEach((t, i) => note(60 - i, 10, staff, "បង្កើតថ្មី", "tool", tools[i], `${t[1]} ${t[2]}`));

  const label = (i: number, qty: number, date: string) => `${MATERIALS[i][1]} ${MATERIALS[i][2]} ${qty > 0 ? "+" : ""}${num(qty)} ${MATERIALS[i][6]} (${day(date)})`;
  const movements = await insertMany(
    c,
    "movements",
    ["slip_id", "material_id", "type", "delta", "unit_price", "project_id", "person", "ref_no", "date", "created_by", "created_at"],
    MOVES.map(([i, days, qty, project], n) => {
      const incoming = qty > 0;
      note(days, 11, staff, incoming ? "ទទួលចូល" : "បើកចេញ", "material", materials[i], label(i, qty, ago(days)));
      return [
        crypto.randomUUID(), materials[i], incoming ? "in" : "out", qty, incoming ? MATERIALS[i][7] : null, incoming ? null : projects[project!],
        incoming ? MATERIALS[i][10] : ["មេការ វិបុល", "ជាង សំណាង", "ជាង ដារ៉ា"][n % 3], `${incoming ? "INV" : "OUT"}-${1001 + n}`, ago(days), staff, at(ago(days), 11),
      ];
    }),
  );

  const customers: number[] = [];
  for (const [i, x] of CUSTOMERS.entries()) {
    const { rows } = await c.query("SELECT id FROM customers WHERE code = $1 AND NOT archived", [x[0]]);
    customers.push(rows[0]?.id ?? (await insertMany(c, "customers", ["code", "name", "phone", "address", "tax_id", "created_at"], [[...x, at(ago(40 - i))]]))[0]);
  }
  for (const [n, s] of SALES.entries()) {
    const code = `DEMO-INV-${String(n + 1).padStart(2, "0")}`;
    const who = s.customer === null ? null : CUSTOMERS[s.customer][1];
    const net = s.lines.reduce((sum, [m, qty]) => sum + qty * MATERIALS[m][8], 0) - (s.discount ?? 0);
    const total = cents(net + cents((net * (s.vat ?? 0)) / 100));
    const [invoice] = await insertMany(
      c,
      "invoices",
      ["slip_id", "code", "customer_id", "date", "due_date", "discount", "vat_rate", "created_by", "created_at"],
      [[crypto.randomUUID(), code, s.customer === null ? null : customers[s.customer], ago(s.days), s.due === undefined ? null : ago(s.due), s.discount ?? null, s.vat ?? null, staff, at(ago(s.days), 13)]],
    );
    const slip = crypto.randomUUID();
    await insertMany(
      c,
      "movements",
      ["slip_id", "material_id", "type", "delta", "unit_price", "unit_cost", "person", "ref_no", "date", "created_by", "created_at", "invoice_id"],
      s.lines.map(([m, qty]) => [slip, materials[m], "out", -qty, MATERIALS[m][8], MATERIALS[m][7], who, code, ago(s.days), staff, at(ago(s.days), 13), invoice]),
    );
    let left = total;
    for (const [days, part] of s.paid) {
      const amount = part === "rest" ? cents(left) : part;
      left -= amount;
      await insertMany(
        c,
        "cash",
        ["slip_id", "kind", "invoice_id", "date", "amount", "method", "party", "ref_no", "created_by", "created_at"],
        [[crypto.randomUUID(), "income", invoice, ago(days), amount, n % 2 ? "cash" : "bank", who, code, staff, at(ago(days), 14)]],
      );
    }
    note(s.days, 13, staff, "លក់ទំនិញ", "invoice", invoice, [code, who, usd(total), `(${day(ago(s.days))})`].filter(Boolean).join(" "));
  }
  const cash = await insertMany(
    c,
    "cash",
    ["slip_id", "kind", "date", "amount", "category", "method", "party", "created_by", "created_at"],
    CASH.map(([kind, days, ...x]) => [crypto.randomUUID(), kind, ago(days), ...x, staff, at(ago(days), 15)]),
  );
  CASH.forEach(([kind, days, amount, category, , party], i) => {
    const action = { income: "កត់ត្រាចំណូល", expense: "កត់ត្រាចំណាយ" }[kind] ?? "បង់ប្រាក់ទិញទំនិញ";
    note(days, 15, staff, action, "cash", cash[i], [usd(amount), category, party, `(${day(ago(days))})`].filter(Boolean).join(" "));
  });

  const loanLabel = (l: Loan) => `${TOOLS[l[0]][1]} ${TOOLS[l[0]][2]}: ${l[1]} (${day(ago(l[4]))})`;
  const loans = await insertMany(
    c,
    "loans",
    ["tool_id", "borrower", "phone", "project_id", "out_date", "due_date", "returned_date", "return_condition", "created_by", "returned_by", "created_at"],
    LOANS.map(([i, who, phone, project, out, due, back, condition]) => [
      tools[i], who, phone, projects[project], ago(out), ago(due), back === null ? null : ago(back), condition, staff, back === null ? null : staff, at(ago(out), 7),
    ]),
  );
  LOANS.forEach((l, i) => {
    note(l[4], 7, staff, "បើកគ្រឿងម៉ូទ័រចេញ", "loan", loans[i], loanLabel(l));
    if (l[6] !== null) note(l[6], 16, staff, "ទទួលគ្រឿងម៉ូទ័រវិញ", "loan", loans[i], loanLabel(l));
  });

  const issued = MOVES.findIndex((m) => m[0] === 0 && m[1] === 2);
  const price = { before: { sale_price: 5.6 }, changes: { sale_price: 5.9 } };
  const phone = { before: { phone: "012 555 102" }, changes: { phone: "012 555 112" } };
  const quantity = { before: { qty: 130 }, changes: { qty: 120 } };
  await insertMany(
    c,
    "change_requests",
    ["entity", "entity_id", "label", "action", "before", "changes", "reason", "status", "requested_by", "requested_at", "reviewed_by", "reviewed_at", "review_note"],
    [
      ["movement", movements[issued], label(0, -130, ago(2)), "update", quantity.before, quantity.changes, "វាយចំនួនច្រឡំ ពិតប្រាកដ 120 បាវ", "pending", staff, at(ago(1), 14), null, null, null],
      ["material", materials[10], `${MATERIALS[10][1]} ${MATERIALS[10][2]}`, "update", price.before, price.changes, "អ្នកផ្គត់ផ្គង់ឡើងថ្លៃ", "pending", staff, at(ago(0), 8), null, null, null],
      ["loan", loans[6], loanLabel(LOANS[6]), "update", phone.before, phone.changes, "អ្នកយកប្រើប្ដូរលេខទូរស័ព្ទ", "rejected", staff, at(ago(8), 9), admin.id, at(ago(8), 15), "លេខចាស់នៅប្រើបាន"],
    ],
  );
  note(1, 14, staff, "ផ្ញើសំណើសុំកែ", "movement", movements[issued], label(0, -130, ago(2)), { ...quantity, reason: "វាយចំនួនច្រឡំ ពិតប្រាកដ 120 បាវ" });
  note(0, 8, staff, "ផ្ញើសំណើសុំកែ", "material", materials[10], `${MATERIALS[10][1]} ${MATERIALS[10][2]}`, { ...price, reason: "អ្នកផ្គត់ផ្គង់ឡើងថ្លៃ" });
  note(8, 15, admin.id, "បដិសេធសំណើ", "loan", loans[6], loanLabel(LOANS[6]), phone);

  const monthEnd = ago(Number(today().slice(8)));
  await insertMany(c, "closings", ["from_date", "to_date", "note", "closed_by"], [[`${monthEnd.slice(0, 8)}01`, monthEnd, "បិទបញ្ជីគំរូ", admin.id]]);
  await insertMany(c, "audit_log", ["user_id", "action", "entity", "entity_id", "label", "detail", "at"], log);
  return true;
}

/** Removes every sample row, and whatever was entered on top of sample goods and machines while trying the app. */
export async function removeSample(c: PoolClient) {
  await c.query("SELECT pg_advisory_xact_lock(727276)");
  const goods = "(SELECT id FROM materials WHERE sample)";
  const machines = "(SELECT id FROM tools WHERE sample)";
  const sales = "(SELECT id FROM invoices WHERE sample)";
  const steps = [
    // An invoice with sample goods goes as a whole, and any real goods on it return to stock.
    `UPDATE invoices SET sample = true WHERE id IN (SELECT invoice_id FROM movements WHERE material_id IN ${goods})`,
    `UPDATE materials m SET qty = m.qty + v.qty
     FROM (SELECT material_id, -sum(delta) AS qty FROM movements WHERE invoice_id IN ${sales} AND NOT voided GROUP BY 1) v
     WHERE v.material_id = m.id AND NOT m.sample`,
    `DELETE FROM change_requests WHERE (entity = 'invoice' AND entity_id IN ${sales})
       OR (entity = 'movement' AND entity_id IN (SELECT id FROM movements WHERE invoice_id IN ${sales}))
       OR (entity = 'cash' AND entity_id IN (SELECT id FROM cash WHERE sample OR invoice_id IN ${sales}))
       OR (entity = 'customer' AND entity_id IN (SELECT id FROM customers WHERE sample))`,
    `DELETE FROM cash WHERE sample OR invoice_id IN ${sales}`,
    `DELETE FROM movements WHERE invoice_id IN ${sales}`,
    "DELETE FROM invoices WHERE sample",
    // A sample customer on a real invoice becomes a real customer.
    "UPDATE customers c SET sample = false WHERE sample AND EXISTS (SELECT 1 FROM invoices WHERE customer_id = c.id)",
    "DELETE FROM customers WHERE sample",
    `DELETE FROM change_requests WHERE sample
       OR (entity = 'material' AND entity_id IN ${goods}) OR (entity = 'tool' AND entity_id IN ${machines})
       OR (entity = 'project' AND entity_id IN (SELECT id FROM projects WHERE sample))
       OR (entity = 'movement' AND entity_id IN (SELECT id FROM movements WHERE material_id IN ${goods}))
       OR (entity = 'loan' AND entity_id IN (SELECT id FROM loans WHERE tool_id IN ${machines}))`,
    `DELETE FROM movements WHERE material_id IN ${goods}`,
    `DELETE FROM loans WHERE tool_id IN ${machines}`,
    "DELETE FROM materials WHERE sample",
    "DELETE FROM tools WHERE sample",
    // A sample site that real records already point to becomes a real site.
    `UPDATE projects p SET sample = false WHERE sample
       AND (EXISTS (SELECT 1 FROM movements WHERE project_id = p.id) OR EXISTS (SELECT 1 FROM loans WHERE project_id = p.id))`,
    "DELETE FROM projects WHERE sample",
    "DELETE FROM closings WHERE sample",
    "DELETE FROM audit_log WHERE sample",
    "DELETE FROM users WHERE sample",
    "DELETE FROM photos p WHERE sample AND NOT EXISTS (SELECT 1 FROM materials WHERE photo_id = p.id) AND NOT EXISTS (SELECT 1 FROM tools WHERE photo_id = p.id)",
  ];
  for (const sql of steps) await c.query(sql);
}
