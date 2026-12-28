import { api } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { getT } from "@/lib/i18n";
import writeExcelFile, { type SheetData } from "write-excel-file/node";
import { excelResponse } from "@/lib/excel";
import { SOURCES, type ImportType } from "@/services/import.service";

/** An Excel file with the right headings and one example row. Required columns carry a star. */
export async function GET(_: Request, { params }: { params: Promise<{ type: string }> }) {
  return api(async () => {
    await requireUser("import.use");
    const { type } = await params;
    if (!Object.hasOwn(SOURCES, type)) throw new AppError("NOT_FOUND");
    const { fields, example } = SOURCES[type as ImportType];
    const t = await getT();
    const cell = { height: 24, alignVertical: "center", borderStyle: "thin", borderColor: "#8a979c" } as const;
    const data = [
      fields.map((f) => ({ value: `${t(f.label ?? `f.${f.name}`)}${f.required ? " *" : ""}`, fontWeight: "bold" as const, backgroundColor: "#dce5e8", ...cell })),
      fields.map((f) => ({ value: example[f.name] ?? "", ...(typeof example[f.name] === "number" ? { type: Number } : { type: String }), ...cell })),
    ] as SheetData;
    const file = await writeExcelFile([{ sheet: t(`import.${type}`).slice(0, 30), data, columns: fields.map((f) => ({ width: Math.max(14, t(f.label ?? `f.${f.name}`).length + 6) })), stickyRowsCount: 1 }], { fontFamily: "Khmer OS", fontSize: 11 }).toBuffer();
    return excelResponse(file, `template-${type}`);
  });
}
