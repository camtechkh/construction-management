import "server-only";
import type { User } from "./auth";
import { closingReport, readPeriod } from "./closing";
import { query } from "./db";
import { CONDITION, day, MOVEMENT_TYPE, num, time, today, TOOL_STATUS } from "./format";
import { listLoans, listMaterials, listMovements, listTools } from "./lists";

export type Column = { label: string; right?: boolean; /** Dropped on A5, where the page is too narrow. */ wide?: boolean };
export type Section = { heading?: string; columns: Column[]; rows: (string | number | null)[][] };
export type Report = { title: string; sub: string; sections: Section[] };

/** The lists that can be exported. Print, picture and Excel all come from here. */
export async function buildReport(kind: string, params: Record<string, string>, user: User, limit: number): Promise<Report | null> {
  const asOf = `គិតត្រឹម ${day(today())}`;
  switch (kind) {
    case "materials":
      return {
        title: "បញ្ជីសម្ភារៈក្នុងស្តុក",
        sub: asOf,
        sections: [{
          columns: [{ label: "លេខកូដ" }, { label: "សម្ភារៈ" }, { label: "ប្រភេទ", wide: true }, { label: "ទីតាំង", wide: true }, { label: "ក្នុងស្តុក", right: true }, { label: "ឯកតា" }, { label: "អប្បបរមា", right: true, wide: true }],
          rows: (await listMaterials(params, limit, 0)).map((m) => [m.code, m.name, m.category, m.location, m.qty, m.unit, m.min_qty]),
        }],
      };
    case "movements": {
      const range = params.from || params.to ? `ពី ${day(params.from)} ដល់ ${day(params.to ?? today())}` : asOf;
      return {
        title: "ប្រវត្តិចេញចូលសម្ភារៈ",
        sub: range,
        sections: [{
          columns: [{ label: "កាលបរិច្ឆេទ" }, { label: "ប្រភេទ" }, { label: "លេខកូដ", wide: true }, { label: "សម្ភារៈ" }, { label: "ចំនួន", right: true }, { label: "ឯកតា" }, { label: "តម្លៃ ($)", right: true, wide: true }, { label: "អ្នកផ្គត់ផ្គង់ / អ្នកទទួល" }, { label: "ការដ្ឋាន", wide: true }, { label: "លេខប័ណ្ណ", wide: true }],
          rows: (await listMovements({ ...params, live: true }, limit, 0)).map((v) => [day(v.date), MOVEMENT_TYPE[v.type].label, v.code, v.name, v.delta, v.unit, v.unit_price, v.person, v.project, v.ref_no]),
        }],
      };
    }
    case "tools":
      return {
        title: "បញ្ជីគ្រឿងម៉ូទ័រ",
        sub: asOf,
        sections: [{
          columns: [{ label: "លេខកូដ" }, { label: "ឈ្មោះ" }, { label: "ម៉ាក / ម៉ូដែល", wide: true }, { label: "លេខស៊េរី", wide: true }, { label: "ស្ថានភាព" }, { label: "អ្នកយកប្រើ" }],
          rows: (await listTools(params, limit, 0)).map((t) => [t.code, t.name, [t.brand, t.model].filter(Boolean).join(" "), t.serial_no, TOOL_STATUS[t.status].label, [t.borrower, t.project].filter(Boolean).join(", ")]),
        }],
      };
    case "loans":
      return {
        title: "ការយកគ្រឿងម៉ូទ័រប្រើ",
        sub: asOf,
        sections: [{
          columns: [{ label: "លេខកូដ" }, { label: "គ្រឿងម៉ូទ័រ" }, { label: "អ្នកយកប្រើ" }, { label: "ទូរស័ព្ទ", wide: true }, { label: "ការដ្ឋាន", wide: true }, { label: "បើកចេញ" }, { label: "ត្រូវប្រគល់", wide: true }, { label: "ប្រគល់វិញ" }, { label: "ស្ថានភាព", wide: true }],
          rows: (await listLoans({ ...params, live: true }, limit, 0)).map((l) => [l.code, l.name, l.borrower, l.phone, l.project, day(l.out_date), day(l.due_date), day(l.returned_date), CONDITION[l.return_condition] ?? (l.late ? "ហួសថ្ងៃ" : "កំពុងប្រើ")]),
        }],
      };
    case "projects":
      return {
        title: "បញ្ជីការដ្ឋាន",
        sub: asOf,
        sections: [{
          columns: [{ label: "ការដ្ឋាន" }, { label: "ទីតាំង" }, { label: "កំណត់ចំណាំ" }],
          rows: (await query("SELECT name, location, note FROM projects WHERE NOT archived ORDER BY name LIMIT $1", [limit])).map((p) => [p.name, p.location, p.note]),
        }],
      };
    case "audit":
      if (user.role !== "admin") return null;
      return {
        title: "កំណត់ហេតុសកម្មភាព",
        sub: asOf,
        sections: [{
          columns: [{ label: "ពេលវេលា" }, { label: "អ្នកប្រើ" }, { label: "សកម្មភាព" }, { label: "ទិន្នន័យ" }],
          rows: (await query("SELECT a.at, a.action, a.label, u.name FROM audit_log a JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT $1", [limit])).map((a) => [time(a.at), a.name, a.action, a.label]),
        }],
      };
    case "closing": {
      const p = readPeriod(params);
      const r = await closingReport(p.from, p.to);
      return {
        title: { day: "របាយការណ៍បិទបញ្ជីប្រចាំថ្ងៃ", week: "របាយការណ៍បិទបញ្ជីប្រចាំសប្ដាហ៍", month: "របាយការណ៍បិទបញ្ជីប្រចាំខែ", range: "របាយការណ៍បិទបញ្ជី" }[p.by],
        sub: p.from === p.to ? `ថ្ងៃទី ${day(p.from)}` : `ពី ${day(p.from)} ដល់ ${day(p.to)}`,
        sections: [
          {
            heading: "សម្ភារៈ",
            columns: [{ label: "លេខកូដ", wide: true }, { label: "សម្ភារៈ" }, { label: "ឯកតា" }, { label: "ដើមគ្រា", right: true }, { label: "ចូល", right: true }, { label: "ចេញ", right: true }, { label: "កែរាប់", right: true }, { label: "ចុងគ្រា", right: true }],
            rows: r.materials.map((m) => [m.code, m.name, m.unit, m.opening, m.received, m.issued, m.adjusted, m.closing]),
          },
          {
            heading: "សម្ភារៈបើកចេញតាមការដ្ឋាន",
            columns: [{ label: "ការដ្ឋាន" }, { label: "លេខកូដ", wide: true }, { label: "សម្ភារៈ" }, { label: "ចំនួន", right: true }, { label: "ឯកតា" }],
            rows: r.projects.map((x) => [x.project, x.code, x.name, x.qty, x.unit]),
          },
          {
            heading: "សង្ខេប",
            columns: [{ label: "មុខ" }, { label: "ចំនួន", right: true }],
            rows: [["តម្លៃទិញចូល ($)", r.cost], ["គ្រឿងម៉ូទ័របើកចេញ", r.tools.out], ["គ្រឿងម៉ូទ័រប្រគល់វិញ", r.tools.returned], ["គ្រឿងម៉ូទ័រនៅក្រៅឃ្លាំងចុងគ្រា", r.tools.still_out]],
          },
        ],
      };
    }
    default:
      return null;
  }
}

/** For paper: numbers get thousands separators and gaps get filled. */
export const forPaper = (r: Report): Report => ({
  ...r,
  sections: r.sections.map((s) => ({ ...s, rows: s.rows.map((row) => row.map((v) => (typeof v === "number" ? num(v, 4) : (v ?? "")))) })),
});
