import "server-only";
import type { User } from "./auth";
import { closingReport, readPeriod } from "./closing";
import { financeReport } from "./finance";
import { query } from "./db";
import { ENTITY_NAMES } from "./fields";
import { CASH_KIND, CONDITION, day, INVOICE_STATUS, invoiceStatus, METHOD, MOVEMENT_TYPE, num, REQUEST_ACTION, REQUEST_STATUS, ROLE, time, today, TOOL_STATUS, usd } from "./format";
import { getT } from "./i18n";
import { asId } from "./params";
import { listActivity, listCash, listCustomers, listInvoices, listLoans, listMaterials, listMovements, listProjects, listRequests, listTools } from "./lists";

export type Column = { label: string; right?: boolean; /** Dropped on A5, where the page is too narrow. */ wide?: boolean };
export type Cell = string | number | null;
/** totals are printed under the last row, each as a label and an amount. */
export type Section = { heading?: string; columns: Column[]; rows: Cell[][]; totals?: [string, string][] };
export type Report = {
  title: string;
  sub: string;
  sections: Section[];
  /** Pairs shown above the table, such as the customer of an invoice. */
  info?: [string, string][];
  /** Lines to sign on, at the end. */
  signatures?: string[];
  /** File name without extension, when the kind of report is not enough. */
  file?: string;
};

const join = (separator: string, ...parts: (string | null)[]) => parts.filter(Boolean).join(separator);

/** The lists that can be exported. Print, picture, PDF and Excel all come from here. */
export async function buildReport(kind: string, params: Record<string, string>, user: User, limit: number): Promise<Report | null> {
  const t = await getT();
  const admin = user.role === "admin";
  const sub =
    params.from || params.to
      ? t("ពី {0} ដល់ {1}", params.from ? day(params.from) : "…", day(params.to ?? today()))
      : t("គិតត្រឹម {0}", day(today()));
  const one = (title: string, columns: Column[], rows: Cell[][], totals?: [string, string][]): Report => ({
    title: t(title),
    sub,
    sections: [{ ...numbered(t("ល.រ"), columns, rows), totals }],
  });

  switch (kind) {
    case "materials":
      return one(
        "បញ្ជីសម្ភារៈក្នុងស្តុក",
        [{ label: t("លេខកូដ") }, { label: t("សម្ភារៈ") }, { label: t("ប្រភេទ"), wide: true }, { label: t("ម៉ាក / ទំហំ"), wide: true }, { label: t("ក្នុងស្តុក"), right: true }, { label: t("ឯកតា") }, { label: t("តម្លៃទិញ ($)"), right: true, wide: true }, { label: t("តម្លៃលក់ ($)"), right: true }],
        (await listMaterials(params, limit, 0)).map((m) => [m.code, m.name, m.category, join(" ", m.brand, m.spec), m.qty, m.unit, m.cost_price, m.sale_price]),
      );
    case "movements":
      return one(
        "ប្រវត្តិចេញចូលសម្ភារៈ",
        [{ label: t("កាលបរិច្ឆេទ") }, { label: t("ប្រភេទ") }, { label: t("សម្ភារៈ") }, { label: t("ចំនួន"), right: true }, { label: t("ឯកតា") }, { label: t("តម្លៃ ($)"), right: true, wide: true }, { label: t("អ្នកផ្គត់ផ្គង់ / អ្នកទទួល") }, { label: t("ការដ្ឋាន"), wide: true }, { label: t("លេខប័ណ្ណ"), wide: true }],
        (await listMovements({ ...params, live: true }, limit, 0)).map((v) => [day(v.date), t(v.invoice_id ? "លក់" : MOVEMENT_TYPE[v.type].label), v.name, v.delta, v.unit, v.unit_price, v.person, v.project, v.ref_no]),
      );
    case "tools":
      return one(
        "បញ្ជីគ្រឿងម៉ូទ័រ",
        [{ label: t("លេខកូដ") }, { label: t("ឈ្មោះ") }, { label: t("ប្រភេទ"), wide: true }, { label: t("ម៉ាក / ម៉ូដែល"), wide: true }, { label: t("លេខស៊េរី"), wide: true }, { label: t("ស្ថានភាព") }, { label: t("អ្នកយកប្រើ") }],
        (await listTools(params, limit, 0)).map((x) => [x.code, x.name, x.category, join(" ", x.brand, x.model), x.serial_no, t(TOOL_STATUS[x.status].label), join(", ", x.borrower, x.project)]),
      );
    case "loans":
      return one(
        "ការយកគ្រឿងម៉ូទ័រប្រើ",
        [{ label: t("លេខកូដ") }, { label: t("គ្រឿងម៉ូទ័រ") }, { label: t("អ្នកយកប្រើ") }, { label: t("ការដ្ឋាន"), wide: true }, { label: t("បើកចេញ") }, { label: t("ត្រូវប្រគល់"), wide: true }, { label: t("ប្រគល់វិញ") }, { label: t("ស្ថានភាព"), wide: true }],
        (await listLoans({ ...params, live: true }, limit, 0)).map((l) => [l.code, l.name, l.borrower, l.project, day(l.out_date), day(l.due_date), day(l.returned_date), t(CONDITION[l.return_condition] ?? (l.late ? "ហួសថ្ងៃ" : "កំពុងប្រើ"))]),
      );
    case "projects":
      return one(
        "បញ្ជីការដ្ឋាន",
        [{ label: t("ការដ្ឋាន") }, { label: t("ទីតាំង") }, { label: t("សម្ភារៈបើកចេញ"), right: true }, { label: t("គ្រឿងម៉ូទ័រកំពុងប្រើ"), right: true }, { label: t("កំណត់ចំណាំ"), wide: true }],
        (await listProjects(params, limit, 0)).map((p) => [p.name, p.location, p.slips, p.tools, p.note]),
      );
    case "requests":
      return one(
        "សំណើសុំកែ",
        [{ label: t("កាលបរិច្ឆេទ") }, { label: t("ស្នើដោយ") }, { label: t("សំណើ") }, { label: t("ទិន្នន័យ") }, { label: t("មូលហេតុ") }, { label: t("ស្ថានភាព") }],
        (await listRequests(params, admin ? null : user.id, limit, 0)).map((r) => [day(r.requested_day), r.requester, t(REQUEST_ACTION[r.action]), r.label, r.reason, t(REQUEST_STATUS[r.status].label)]),
      );
    case "audit":
      if (!admin) return null;
      return one(
        "តាមដានសកម្មភាព",
        [{ label: t("ពេលវេលា") }, { label: t("អ្នកប្រើ") }, { label: t("សកម្មភាព") }, { label: t("ប្រភេទ"), wide: true }, { label: t("ទិន្នន័យ") }],
        (await listActivity(params, limit, 0)).map((a) => [time(a.at), a.name, t(a.action), t(ENTITY_NAMES[a.entity] ?? a.entity), a.label]),
      );
    case "users":
      if (!admin) return null;
      return one(
        "អ្នកប្រើប្រាស់",
        [{ label: t("ឈ្មោះ") }, { label: t("ឈ្មោះគណនី") }, { label: t("តួនាទី") }, { label: t("ស្ថានភាព") }],
        (await query("SELECT name, username, role, active FROM users WHERE NOT sample ORDER BY id")).map((u) => [u.name, u.username, t(ROLE[u.role]), u.active ? t("កំពុងប្រើ") : t("បានបិទ")]),
      );
    case "customers":
      return one(
        "បញ្ជីអតិថិជន",
        [{ label: t("លេខកូដ") }, { label: t("ឈ្មោះអតិថិជន") }, { label: t("លេខទូរស័ព្ទ") }, { label: t("អាសយដ្ឋាន"), wide: true }, { label: t("វិក្កយបត្រ"), right: true, wide: true }, { label: t("ទិញសរុប ($)"), right: true }, { label: t("នៅជំពាក់ ($)"), right: true }],
        (await listCustomers(params, limit, 0)).map((c) => [c.code, c.name, c.phone, c.address, c.invoices, c.bought, c.owed]),
      );
    case "invoices": {
      const rows = await listInvoices({ ...params, live: true }, limit, 0);
      const [first] = rows;
      return one(
        "បញ្ជីវិក្កយបត្រ",
        [{ label: t("លេខវិក្កយបត្រ") }, { label: t("កាលបរិច្ឆេទ") }, { label: t("អតិថិជន") }, { label: t("សរុប ($)"), right: true }, { label: t("បានបង់ ($)"), right: true }, { label: t("នៅជំពាក់ ($)"), right: true }, { label: t("ស្ថានភាព"), wide: true }],
        rows.map((i) => [i.code, day(i.date), i.customer ?? t("អតិថិជនទូទៅ"), i.amount, i.paid, i.owed, t(INVOICE_STATUS[invoiceStatus({ total: i.amount, paid: i.paid })].label)]),
        first && [[t("សរុប"), usd(first.sum_total)], [t("បានបង់"), usd(first.sum_paid)], [t("នៅជំពាក់"), usd(first.sum_total - first.sum_paid)]],
      );
    }
    case "cash": {
      const rows = await listCash({ ...params, live: true }, limit, 0);
      const [first] = rows;
      return one(
        "ចំណូល ចំណាយ",
        [{ label: t("កាលបរិច្ឆេទ") }, { label: t("មុខ") }, { label: t("ប្រភេទ") }, { label: t("បង់ដោយ / បង់ទៅ") }, { label: t("វិធីបង់ប្រាក់"), wide: true }, { label: t("លេខប័ណ្ណ"), wide: true }, { label: t("ចូល ($)"), right: true }, { label: t("ចេញ ($)"), right: true }],
        rows.map((m) => [day(m.date), t(CASH_KIND[m.kind].label), m.invoice_id ? t("លក់ទំនិញ") : m.category, m.party, t(METHOD[m.method]), m.ref_no, m.kind === "income" ? m.amount : null, m.kind === "income" ? null : m.amount]),
        first && [[t("ប្រាក់ចូល"), usd(first.sum_in)], [t("ប្រាក់ចេញ"), usd(first.sum_out)], [t("នៅសល់"), usd(first.sum_in - first.sum_out)]],
      );
    }
    case "invoice": {
      const id = asId(params.id);
      const [i] = await query(
        `SELECT i.*, x.*, c.name AS customer, c.code AS customer_code, c.phone, c.address, c.tax_id, u.name AS seller
         FROM invoices i JOIN invoice_totals x ON x.id = i.id JOIN users u ON u.id = i.created_by LEFT JOIN customers c ON c.id = i.customer_id
         WHERE i.id = $1 AND NOT i.voided`,
        [id],
      );
      if (!i) return null;
      const lines = await query(
        `SELECT v.*, m.code, m.name, m.brand, m.spec, m.unit FROM movements v JOIN materials m ON m.id = v.material_id
         WHERE v.invoice_id = $1 AND NOT v.voided ORDER BY v.id`,
        [id],
      );
      const totals: [string, string][] = [[t("សរុបទំនិញ"), usd(i.subtotal)]];
      if (i.discount) totals.push([t("បញ្ចុះតម្លៃ"), usd(-i.discount)]);
      if (i.vat_rate) totals.push([t("អាករ VAT {0}%", i.vat_rate), usd(i.vat)]);
      totals.push([t("សរុបត្រូវបង់"), usd(i.total)], [t("បានបង់"), usd(i.paid)], [t("នៅជំពាក់"), usd(i.total - i.paid)]);
      const info: [string, string | null][] = [
        [t("អតិថិជន"), i.customer ?? t("អតិថិជនទូទៅ")],
        [t("លេខវិក្កយបត្រ"), i.code],
        [t("លេខទូរស័ព្ទ"), i.phone],
        [t("កាលបរិច្ឆេទ"), day(i.date)],
        [t("អាសយដ្ឋាន"), i.address],
        [t("ថ្ងៃត្រូវបង់ប្រាក់"), i.due_date && day(i.due_date)],
        ["VAT TIN", i.tax_id],
        [t("អ្នកលក់"), i.seller],
        [t("កំណត់ចំណាំ"), i.note],
      ];
      return {
        title: t("វិក្កយបត្រ"),
        sub: "",
        file: i.code,
        info: info.filter((x): x is [string, string] => !!x[1]),
        sections: [
          {
            ...numbered(
              t("ល.រ"),
              [{ label: t("លេខកូដ"), wide: true }, { label: t("ទំនិញ") }, { label: t("ចំនួន"), right: true }, { label: t("ឯកតា") }, { label: t("តម្លៃឯកតា ($)"), right: true }, { label: t("សរុប ($)"), right: true }],
              lines.map((v) => [v.code, join(" ", v.name, v.brand, v.spec), -v.delta, v.unit, v.unit_price, Math.round(-v.delta * v.unit_price * 100) / 100]),
            ),
            totals,
          },
        ],
        signatures: [t("អ្នកទិញ"), t("អ្នកលក់")],
      };
    }
    case "closing": {
      const p = readPeriod(params);
      const [r, f] = await Promise.all([closingReport(p.from, p.to, params), financeReport(p.from, p.to)]);
      const money = (label: string) => [{ label }, { label: t("ចំនួនប្រាក់ ($)"), right: true }];
      const no = t("ល.រ");
      return {
        title: t({ day: "របាយការណ៍បិទបញ្ជីប្រចាំថ្ងៃ", week: "របាយការណ៍បិទបញ្ជីប្រចាំសប្ដាហ៍", month: "របាយការណ៍បិទបញ្ជីប្រចាំខែ", range: "របាយការណ៍បិទបញ្ជី" }[p.by]),
        sub: p.from === p.to ? t("ថ្ងៃទី {0}", day(p.from)) : t("ពី {0} ដល់ {1}", day(p.from), day(p.to)),
        sections: [
          {
            heading: t("ការលក់ ចំណូល និងចំណាយ"),
            columns: money(t("មុខ")),
            rows: f.lines(admin).map((l) => [t(l.label), usd(l.amount)]),
          },
          { heading: t("ចំណាយតាមប្រភេទ"), columns: money(t("ប្រភេទ")), rows: f.expenses.map((x) => [x.category, usd(x.amount)]) },
          { heading: t("លក់តាមអតិថិជន"), columns: money(t("អតិថិជន")), rows: f.customers.map((x) => [x.name ?? t("អតិថិជនទូទៅ"), usd(x.amount)]) },
          {
            heading: t("ទំនិញលក់បាន"),
            columns: [{ label: t("ទំនិញ") }, { label: t("ចំនួន"), right: true }, { label: t("ឯកតា") }, { label: t("ចំនួនប្រាក់ ($)"), right: true }],
            rows: f.goods.map((x) => [x.name, x.qty, x.unit, usd(x.amount)]),
          },
          {
            heading: t("សម្ភារៈ"),
            ...numbered(
              no,
              [{ label: t("លេខកូដ"), wide: true }, { label: t("សម្ភារៈ") }, { label: t("ឯកតា") }, { label: t("ដើមគ្រា"), right: true }, { label: t("ចូល"), right: true }, { label: t("ចេញ"), right: true }, { label: t("កែរាប់"), right: true }, { label: t("ចុងគ្រា"), right: true }],
              r.materials.map((m) => [m.code, m.name, m.unit, m.opening, m.received, m.issued, m.adjusted, m.closing]),
            ),
          },
          {
            heading: t("សម្ភារៈបើកចេញតាមការដ្ឋាន"),
            ...numbered(
              no,
              [{ label: t("ការដ្ឋាន") }, { label: t("លេខកូដ"), wide: true }, { label: t("សម្ភារៈ") }, { label: t("ចំនួន"), right: true }, { label: t("ឯកតា") }],
              r.projects.map((x) => [x.project ?? t("មិនបញ្ជាក់ការដ្ឋាន"), x.code, x.name, x.qty, x.unit]),
            ),
          },
          {
            heading: t("សង្ខេប"),
            columns: [{ label: t("មុខ") }, { label: t("ចំនួន"), right: true }],
            rows: [
              [t("តម្លៃទិញចូល ($)"), r.cost],
              [t("គ្រឿងម៉ូទ័របើកចេញ"), r.tools.out],
              [t("គ្រឿងម៉ូទ័រប្រគល់វិញ"), r.tools.returned],
              [t("គ្រឿងម៉ូទ័រនៅក្រៅឃ្លាំងចុងគ្រា"), r.tools.still_out],
            ],
          },
        ],
      };
    }
    default:
      return null;
  }
}

const numbered = (label: string, columns: Column[], rows: Cell[][]): Section => ({
  columns: [{ label, right: true }, ...columns],
  rows: rows.map((row, i) => [i + 1, ...row]),
});

const cents = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 });

/** For paper: numbers get thousands separators, money gets its cents, and gaps get filled. */
export const forPaper = (r: Report): Report => ({
  ...r,
  sections: r.sections.map((s) => ({ ...s, rows: s.rows.map((row) => row.map((v, j) => (typeof v === "number" ? (s.columns[j].label.endsWith("($)") ? cents(v) : num(v, 4)) : (v ?? "")))) })),
});
