import writeExcelFile, { type SheetData } from "write-excel-file/node";
import { getUser } from "@/lib/auth";
import { getBusiness } from "@/lib/business";
import { time, today } from "@/lib/format";
import { getT } from "@/lib/i18n";
import { buildReport } from "@/lib/reports";

const ROW = 24; // Khmer letters need taller rows than the Excel default.
const GRID = { borderColor: "#7d8b89", borderStyle: "thin", height: ROW, alignVertical: "center" } as const;

// Prints every column on one A4 page width.
const FIT_WIDTH = {
  files: {
    transform: {
      "xl/worksheets/sheet{id}.xml": {
        transform: (xml: string) =>
          xml.replace("<dimension", '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension').replace("<pageSetup ", '<pageSetup fitToWidth="1" fitToHeight="0" '),
      },
    },
  },
};

/** One worksheet per section, each with the company header on top. */
export async function GET(request: Request, { params }: { params: Promise<{ kind: string }> }) {
  const user = await getUser();
  if (!user) return Response.redirect(new URL("/login", request.url));
  const { kind } = await params;
  const search = Object.fromEntries([...new URL(request.url).searchParams].filter(([, v]) => v));
  const [t, business, report] = await Promise.all([getT(), getBusiness(), buildReport(kind, search, user, 50000)]);
  if (!report) return new Response("Not found", { status: 404 });

  const contact = [business.address, business.phone, business.email].filter(Boolean).join(" | ");
  const sheets = report.sections.map((section, i) => {
    const span = section.columns.length;
    const line = (value: string, style: object = {}) => [{ value, columnSpan: span, height: ROW, ...style }, ...Array(span - 1).fill(null)];
    const head: SheetData = [
      line([business.name, business.warehouse].filter(Boolean).join(" - "), { fontWeight: "bold", fontSize: 15, textColor: "#14363d" }),
      line(contact || " "),
      line(section.heading ? `${report.title}: ${section.heading}` : report.title, { fontWeight: "bold", fontSize: 13, align: "center" }),
      line(report.sub, { align: "center" }),
      ...(report.info ?? []).map(([k, v]) => line(`${k}: ${v}`)),
      line(`${t("ថ្ងៃទាញចេញ")}: ${time(new Date())}`, { align: "right" }),
    ];
    const titles = section.columns.map((c) => ({
      value: c.label,
      fontWeight: "bold" as const,
      backgroundColor: "#dfe8e6",
      align: c.right ? ("right" as const) : ("left" as const),
      ...GRID,
    }));
    const body = section.rows.map((row) =>
      row.map((v, j) => ({
        ...(typeof v === "number" ? { value: v, type: Number, format: Number.isInteger(v) ? "#,##0" : "#,##0.00##" } : { value: v ?? "", type: String }),
        align: section.columns[j].right ? ("right" as const) : ("left" as const),
        ...GRID,
      })),
    );
    const totals = (section.totals ?? []).map(([label, amount]) => [
      { value: label, columnSpan: span - 1, align: "right" as const, fontWeight: "bold" as const, ...GRID },
      ...Array(span - 2).fill(null),
      { value: amount, align: "right" as const, fontWeight: "bold" as const, ...GRID },
    ]);
    return {
      sheet: (section.heading ?? report.title).replace(/[\\/?*[\]:]/g, " ").slice(0, 28) + (i ? ` ${i + 1}` : ""),
      data: [...head, titles, ...body, ...totals] as SheetData,
      columns: section.columns.map((c, j) => ({
        width: Math.min(45, Math.max(6, c.label.length + 3, ...section.rows.slice(0, 500).map((r) => String(r[j] ?? "").length + 2))),
      })),
      // The library accepts "portrait" and then also sets A4; its types only list "landscape".
      orientation: "portrait" as "landscape",
      stickyRowsCount: head.length + 1,
      ...(section.rows.length > 1 && {
        autoFilter: { from: { row: head.length + 1, column: 1 }, to: { row: head.length + 1 + section.rows.length, column: span } },
      }),
    };
  });
  const file = await writeExcelFile(sheets, { fontFamily: "Khmer OS", fontSize: 11, features: [FIT_WIDTH] }).toBuffer();
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${report.file ?? `${kind}-${today()}`}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
