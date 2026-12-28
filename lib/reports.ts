import "server-only";
import type { User } from "./auth";
import { closingReport, readPeriod } from "./closing";
import { query } from "./db";
import { ENTITY_NAMES } from "./fields";
import { CONDITION, day, MOVEMENT_TYPE, num, REQUEST_ACTION, REQUEST_STATUS, ROLE, time, today, TOOL_STATUS } from "./format";
import { getT } from "./i18n";
import { listActivity, listLoans, listMaterials, listMovements, listProjects, listRequests, listTools } from "./lists";

export type Column = { label: string; right?: boolean; /** Dropped on A5, where the page is too narrow. */ wide?: boolean };
export type Cell = string | number | null;
export type Section = { heading?: string; columns: Column[]; rows: Cell[][] };
export type Report = { title: string; sub: string; sections: Section[] };

const join = (separator: string, ...parts: (string | null)[]) => parts.filter(Boolean).join(separator);

/** The lists that can be exported. Print, picture, PDF and Excel all come from here. */
export async function buildReport(kind: string, params: Record<string, string>, user: User, limit: number): Promise<Report | null> {
  const t = await getT();
  const admin = user.role === "admin";
  const sub =
    params.from || params.to
      ? t("ពី {0} ដល់ {1}", params.from ? day(params.from) : "…", day(params.to ?? today()))
      : t("គិតត្រឹម {0}", day(today()));
  const one = (title: string, columns: Column[], rows: Cell[][]): Report => ({ title: t(title), sub, sections: [numbered(t("ល.រ"), columns, rows)] });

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
        (await listMovements({ ...params, live: true }, limit, 0)).map((v) => [day(v.date), t(MOVEMENT_TYPE[v.type].label), v.name, v.delta, v.unit, v.unit_price, v.person, v.project, v.ref_no]),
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
    case "closing": {
      const p = readPeriod(params);
      const r = await closingReport(p.from, p.to, params);
      const no = t("ល.រ");
      return {
        title: t({ day: "របាយការណ៍បិទបញ្ជីប្រចាំថ្ងៃ", week: "របាយការណ៍បិទបញ្ជីប្រចាំសប្ដាហ៍", month: "របាយការណ៍បិទបញ្ជីប្រចាំខែ", range: "របាយការណ៍បិទបញ្ជី" }[p.by]),
        sub: p.from === p.to ? t("ថ្ងៃទី {0}", day(p.from)) : t("ពី {0} ដល់ {1}", day(p.from), day(p.to)),
        sections: [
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

/** For paper: numbers get thousands separators and gaps get filled. */
export const forPaper = (r: Report): Report => ({
  ...r,
  sections: r.sections.map((s) => ({ ...s, rows: s.rows.map((row) => row.map((v) => (typeof v === "number" ? num(v, 4) : (v ?? "")))) })),
});
