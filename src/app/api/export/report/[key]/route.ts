import { api, query } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { excelResponse, workbook } from "@/lib/excel";
import { getT } from "@/lib/i18n";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { today } from "@/lib/utils";
import { runReport } from "@/modules/reports";
import type { Cell } from "@/types/list";

export async function GET(request: Request, { params }: { params: Promise<{ key: string }> }) {
  return api(async () => {
    const user = await requireUser("reports.view");
    const [{ key }, t, settings] = [await params, await getT(), await getSettings()];
    const r = await runReport(key, query(request), user, t);
    // One sheet, with a heading line above every part, so the whole report can be read and added up in one place.
    const first = r.columns.find((c) => c.type === "text")?.key ?? r.columns[0].key;
    const rows = r.sections.flatMap((s): Record<string, Cell>[] => [...(s.title ? [{ [first]: s.title }] : []), ...s.rows.map((x) => x.cells), ...(s.total ? [s.total] : [])]);
    const file = await workbook([{ name: r.title, title: r.title, sub: r.period, columns: r.columns, rows }], settings, t);
    await prisma.exportJob.create({ data: { exportType: `report:${key}`, fileFormat: "XLSX", requestedById: user.id, rowCount: rows.length } });
    return excelResponse(file, `${key}-${today()}`);
  });
}
