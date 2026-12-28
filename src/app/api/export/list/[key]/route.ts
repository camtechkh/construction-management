import { api, query } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { excelResponse, workbook } from "@/lib/excel";
import { getT } from "@/lib/i18n";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { formatDate, today } from "@/lib/utils";
import { runList } from "@/modules/lists";

export async function GET(request: Request, { params }: { params: Promise<{ key: string }> }) {
  return api(async () => {
    const user = await requireUser();
    const [{ key }, t, settings] = [await params, await getT(), await getSettings()];
    const q = query(request);
    const list = await runList(key, q, { t, user }, { all: 20_000 });
    const label = list.columns.find((c) => c.type !== "image")!.key;
    const file = await workbook([{ name: list.title, title: list.title, sub: q.from || q.to ? t("report.period", { from: formatDate(q.from) || "…", to: formatDate(q.to) || "…" }) : undefined, columns: list.columns, rows: list.rows.map((r) => r.cells), totals: list.totals && [{ [label]: t("total"), ...list.totals }] }], settings, t);
    await prisma.exportJob.create({ data: { exportType: key, fileFormat: "XLSX", requestedById: user.id, rowCount: list.rows.length } });
    return excelResponse(file, `${key}-${today()}`);
  });
}
