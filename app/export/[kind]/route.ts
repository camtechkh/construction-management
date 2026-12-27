import { getUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { CONDITION, MOVEMENT_TYPE, today, TOOL_STATUS } from "@/lib/format";
import { listLoans, listMovements } from "@/lib/lists";

const LIMIT = 100000;

function cell(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "number") return String(v);
  // A leading = + - @ would run as a formula when the file is opened in Excel.
  const s = /^[=+\-@\t\r]/.test(String(v)) ? `'${v}` : String(v);
  return `"${s.replaceAll('"', '""')}"`;
}

async function table(kind: string, search: URLSearchParams): Promise<unknown[][] | null> {
  switch (kind) {
    case "materials":
      return [
        ["លេខកូដ", "ឈ្មោះ", "ប្រភេទ", "ឯកតា", "ក្នុងស្តុក", "អប្បបរមា", "ទីតាំង", "កំណត់ចំណាំ"],
        ...(await query("SELECT * FROM materials WHERE NOT archived ORDER BY name")).map((m) => [
          m.code, m.name, m.category, m.unit, m.qty, m.min_qty, m.location, m.note,
        ]),
      ];
    case "movements":
      return [
        ["កាលបរិច្ឆេទ", "ប្រភេទ", "លេខកូដ", "សម្ភារៈ", "ចំនួន", "ឯកតា", "តម្លៃឯកតា ($)", "អ្នកផ្គត់ផ្គង់ / អ្នកទទួល", "ការដ្ឋាន", "លេខប័ណ្ណ", "កំណត់ចំណាំ", "អ្នកបញ្ចូល"],
        ...(await listMovements(Object.fromEntries(search), LIMIT, 0))
          .filter((v) => !v.voided)
          .map((v) => [v.date, MOVEMENT_TYPE[v.type].label, v.code, v.name, v.delta, v.unit, v.unit_price, v.person, v.project, v.ref_no, v.note, v.user_name]),
      ];
    case "tools":
      return [
        ["លេខកូដ", "ឈ្មោះ", "ប្រភេទ", "ម៉ាក", "ម៉ូដែល", "លេខស៊េរី", "ស្ថានភាព", "ទីតាំង", "កំណត់ចំណាំ"],
        ...(await query("SELECT * FROM tools WHERE NOT archived ORDER BY code")).map((t) => [
          t.code, t.name, t.category, t.brand, t.model, t.serial_no, TOOL_STATUS[t.status].label, t.location, t.note,
        ]),
      ];
    case "loans":
      return [
        ["លេខកូដ", "គ្រឿងម៉ូទ័រ", "អ្នកយកប្រើ", "ទូរស័ព្ទ", "ការដ្ឋាន", "ថ្ងៃបើកចេញ", "ថ្ងៃត្រូវប្រគល់", "ថ្ងៃប្រគល់វិញ", "ស្ថានភាពពេលប្រគល់", "កំណត់ចំណាំ"],
        ...(await listLoans({ show: "all" }, LIMIT, 0))
          .filter((l) => !l.voided)
          .map((l) => [l.code, l.name, l.borrower, l.phone, l.project, l.out_date, l.due_date, l.returned_date, CONDITION[l.return_condition], [l.note, l.return_note].filter(Boolean).join("; ")]),
      ];
    default:
      return null;
  }
}

export async function GET(request: Request, { params }: { params: Promise<{ kind: string }> }) {
  if (!(await getUser())) return Response.redirect(new URL("/login", request.url));
  const { kind } = await params;
  const rows = await table(kind, new URL(request.url).searchParams);
  if (!rows) return new Response("Not found", { status: 404 });
  // The byte order mark makes Excel read the Khmer text as UTF-8.
  return new Response("\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${kind}-${today()}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
