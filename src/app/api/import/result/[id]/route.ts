import { api } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { excelResponse, workbook } from "@/lib/excel";
import { getT } from "@/lib/i18n";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { isUuid } from "@/lib/validations";
import { SOURCES, type ImportRow, type ImportType } from "@/services/import.service";

/** The outcome of an import, row by row, to correct what was refused. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  return api(async () => {
    const user = await requireUser("import.use");
    const { id } = await params;
    const job = isUuid(id) ? await prisma.importJob.findUnique({ where: { id } }) : null;
    if (!job || (job.uploadedById !== user.id && user.role !== "ADMIN")) throw new AppError("NOT_FOUND");
    const t = await getT();
    const { fields } = SOURCES[job.importType as ImportType];
    const shown = fields.filter((f) => f.type !== "lookup");
    const rows = (job.rows as unknown as ImportRow[]).map((r) => ({ line: r.line, result: r.error ? t("import.refused") : t(job.status === "COMPLETED" ? "import.saved" : "import.good"), reason: r.error ? t(`err.${r.error.code}`, r.error.params) : "", ...Object.fromEntries(shown.map((f) => [f.name, r.values[f.name] ?? ""])) }));
    const text = (key: string, label: string) => ({ key, label, type: "text" as const });
    const file = await workbook([{ name: t("import.report"), title: `${t("import.report")}: ${job.fileName}`, columns: [{ key: "line", label: t("f.line"), type: "number" }, text("result", t("import.result")), text("reason", t("f.reason")), ...shown.map((f) => text(f.name, t(f.label ?? `f.${f.name}`)))], rows }], await getSettings(), t);
    return excelResponse(file, `import-${job.importType}`);
  });
}
