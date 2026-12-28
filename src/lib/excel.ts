import "server-only";
import writeExcelFile, { type SheetData } from "write-excel-file/node";
import type { Settings } from "./settings";
import type { T } from "./translate";
import { formatDate, formatDateTime } from "./utils";
import type { Cell, Column } from "@/types/list";

export type Sheet = { name: string; title: string; sub?: string; columns: Column[]; rows: Record<string, Cell>[]; totals?: Record<string, Cell>[]; };
const ROW = 24; // Khmer letters need taller rows than the Excel default.
const GRID = { borderColor: "#8a979c", borderStyle: "thin", height: ROW, alignVertical: "center" } as const;
const right = (c: Column) => c.type === "number" || c.type === "money";

// Prints every column on the width of one A4 page.
const FIT_WIDTH = {
  files: { transform: { "xl/worksheets/sheet{id}.xml": { transform: (xml: string) => xml.replace("<dimension", '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension').replace("<pageSetup ", '<pageSetup fitToWidth="1" fitToHeight="0" ') } } },
};
const text = (c: Column, v: Cell) => (v === null || v === undefined ? "" : c.type === "date" ? formatDate(String(v)) : c.type === "datetime" ? formatDateTime(String(v)) : String(v));

/** A4 portrait workbook with the company on top. Numbers stay numbers, so they can be added up in Excel. */
export async function workbook(sheets: Sheet[], s: Settings, t: T) {
  const company = t.nameOf({ nameKh: s.companyNameKh, nameEn: s.companyNameEn });
  const contact = [s.companyAddress, s.companyPhone, s.companyEmail].filter(Boolean).join(" | ");
  const pages = sheets.map((sheet, i) => {
    const columns = sheet.columns.filter((c) => c.type !== "image");
    const span = columns.length;
    const line = (value: string, style: object = {}) => [{ value, columnSpan: span, height: ROW, ...style }, ...Array(span - 1).fill(null)];
    const head = [line(company, { fontWeight: "bold", fontSize: 15 }), line(contact || " "), line(sheet.title, { fontWeight: "bold", fontSize: 13, align: "center" }), line(sheet.sub || " ", { align: "center" }), line(`${t("printedAt")}: ${formatDateTime(new Date())}`, { align: "right" })];
    const cell = (c: Column, v: Cell, bold = false) => ({
      ...(right(c) && typeof v === "number" ? { value: v, type: Number, format: c.type === "money" ? "#,##0.00##" : "#,##0.###" } : { value: text(c, v), type: String }),
      align: right(c) ? ("right" as const) : ("left" as const), ...(bold && { fontWeight: "bold" as const, backgroundColor: "#eef2f3" }), ...GRID,
    });
    return {
      sheet: sheet.name.replace(/[\\/?*[\]:]/g, " ").slice(0, 26) + (i ? ` ${i + 1}` : ""),
      data: [
        ...head,
        columns.map((c) => ({ value: c.label, fontWeight: "bold" as const, backgroundColor: "#dce5e8", align: right(c) ? ("right" as const) : ("left" as const), ...GRID })),
        ...sheet.rows.map((r) => columns.map((c) => cell(c, r[c.key] ?? null))),
        ...(sheet.totals ?? []).map((r) => columns.map((c) => cell(c, r[c.key] ?? null, true))),
      ] as SheetData,
      columns: columns.map((c) => ({ width: Math.min(45, Math.max(7, c.label.length + 3, ...sheet.rows.slice(0, 500).map((r) => text(c, r[c.key] ?? null).length + 2))) })),
      // The library accepts "portrait" and then also sets A4; its types only list "landscape".
      orientation: "portrait" as "landscape",
      stickyRowsCount: head.length + 1,
    };
  });
  return writeExcelFile(pages, { fontFamily: "Khmer OS", fontSize: 11, features: [FIT_WIDTH] }).toBuffer();
}

export function excelResponse(file: Buffer, name: string) {
  return new Response(new Uint8Array(file), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${name}.xlsx"`, "Cache-Control": "no-store" } });
}
