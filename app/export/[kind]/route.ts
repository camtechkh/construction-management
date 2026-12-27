import { getUser } from "@/lib/auth";
import { getBusiness } from "@/lib/business";
import { time, today } from "@/lib/format";
import { buildReport } from "@/lib/reports";

function cell(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "number") return String(v);
  // A leading = + - @ would run as a formula when the file is opened in Excel.
  const s = /^[=+\-@\t\r]/.test(String(v)) ? `'${v}` : String(v);
  return `"${s.replaceAll('"', '""')}"`;
}

export async function GET(request: Request, { params }: { params: Promise<{ kind: string }> }) {
  const user = await getUser();
  if (!user) return Response.redirect(new URL("/login", request.url));
  const { kind } = await params;
  const search = Object.fromEntries([...new URL(request.url).searchParams].filter(([, v]) => v));
  const [business, report] = await Promise.all([getBusiness(), buildReport(kind, search, user, 100000)]);
  if (!report) return new Response("Not found", { status: 404 });
  const lines: unknown[][] = [[business.name], [report.title, report.sub], ["ថ្ងៃទាញចេញ", time(new Date())]];
  for (const s of report.sections) lines.push([], ...(s.heading ? [[s.heading]] : []), s.columns.map((c) => c.label), ...s.rows);
  // The byte order mark makes Excel read the Khmer text as UTF-8.
  return new Response("\uFEFF" + lines.map((r) => r.map(cell).join(",")).join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${kind}-${today()}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
