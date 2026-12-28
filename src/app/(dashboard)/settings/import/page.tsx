import Link from "next/link";
import { Download } from "lucide-react";
import { notFound } from "next/navigation";
import { ImportConfirm, ImportStart } from "@/components/settings/data-tools";
import { PageHeader, Panel } from "@/components/shared/page-header";
import { Tiles } from "@/components/shared/record-page";
import { Status } from "@/components/shared/status";
import { Button } from "@/components/ui/button";
import { requirePage } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { can } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { formatDateTime, formatNumber } from "@/lib/utils";
import { isUuid } from "@/lib/validations";
import { describe } from "@/modules/record-view";
import { IMPORTS, SOURCES, type ImportRow, type ImportType } from "@/services/import.service";

const MASTER: Partial<Record<ImportType, string>> = { materials: "material", equipment: "equipment", suppliers: "supplier", customers: "customer", projects: "project" };
const PREVIEW = 200;

export default async function Page({ searchParams }: { searchParams: Promise<{ job?: string }> }) {
  const user = await requirePage("import.use");
  const [t, { job: id }] = [await getT(), await searchParams];
  if (id) {
    const job = isUuid(id) ? await prisma.importJob.findUnique({ where: { id } }) : null;
    if (!job || (job.uploadedById !== user.id && user.role !== "ADMIN")) notFound();
    const type = job.importType as ImportType;
    const { fields } = SOURCES[type];
    const all = job.rows as unknown as ImportRow[];
    // What was refused comes first: that is what needs a look.
    const rows = [...all.filter((r) => r.error), ...all.filter((r) => !r.error)].slice(0, PREVIEW);
    const shown = type === "opening" ? { ...Object.fromEntries((await prisma.material.findMany({ where: { id: { in: rows.map((r) => r.values.materialId).filter(isUuid) } } })).map((m) => [m.id, `${m.code} ${t.nameOf(m)}`])) } : {};
    const texts = await Promise.all(rows.map((r) => describe(MASTER[type] ?? "", r.values, user, t)));
    return (
      <>
        <PageHeader title={t(`import.${type}`)} note={job.fileName} back={{ href: "/settings/import", label: t("tab.import") }}>
          <Button asChild variant="outline" className="h-10"><a href={`/api/import/result/${id}`} download><Download /> {t("import.report")}</a></Button>
          {job.status === "VALIDATED" && job.uploadedById === user.id && <ImportConfirm id={id} good={job.successRows} />}
        </PageHeader>
        <Tiles items={[[t("import.total"), formatNumber(job.totalRows)], [t(job.status === "COMPLETED" ? "import.saved" : "import.good"), formatNumber(job.successRows)], [t("import.refused"), formatNumber(job.failedRows), job.failedRows > 0], [t("f.status"), t(`status.${job.status}`)]]} />
        <div className="mt-4 overflow-x-auto rounded-lg border bg-card">
          <table className="grid-table">
            <thead><tr><th className="n">{t("f.line")}</th><th>{t("import.result")}</th>{fields.map((f) => <th key={f.name}>{t(f.label ?? `f.${f.name}`)}</th>)}</tr></thead>
            <tbody>{rows.map((r, i) => (
              <tr key={r.line}>
                <td className="n">{r.line}</td>
                <td className="min-w-56">{r.error ? <span className="text-destructive">{t(`err.${r.error.code}`, r.error.params)}</span> : <Status value="APPROVED" label={t(job.status === "COMPLETED" ? "import.saved" : "import.good")} />}</td>
                {fields.map((f) => <td key={f.name}>{shown[r.values[f.name]] ?? texts[i][f.name]}</td>)}
              </tr>
            ))}</tbody>
          </table>
        </div>
        {all.length > PREVIEW && <p className="mt-2 text-muted-foreground">{t("import.first", { count: PREVIEW })}</p>}
      </>
    );
  }
  const jobs = await prisma.importJob.findMany({ where: user.role === "ADMIN" ? {} : { uploadedById: user.id }, orderBy: { createdAt: "desc" }, take: 20, include: { uploadedBy: true } });
  return (
    <div className="space-y-4">
      <PageHeader title={t("tab.import")} />
      <ImportStart types={IMPORTS.filter((i) => can(user, SOURCES[i].permission))} />
      {jobs.length > 0 && (
        <Panel title={t("import.history")}>
          <div className="overflow-x-auto rounded-md border"><table className="grid-table">
            <thead><tr><th>{t("f.time")}</th><th>{t("f.fileName")}</th><th>{t("f.type")}</th><th className="n">{t("import.good")}</th><th className="n">{t("import.refused")}</th><th>{t("f.user")}</th><th>{t("f.status")}</th></tr></thead>
            <tbody>{jobs.map((j) => <tr key={j.id}><td className="whitespace-nowrap"><Link className="link" href={`/settings/import?job=${j.id}`}>{formatDateTime(j.createdAt)}</Link></td><td>{j.fileName}</td><td>{t(`import.${j.importType}`)}</td><td className="n">{j.successRows}</td><td className="n">{j.failedRows}</td><td>{j.uploadedBy.name}</td><td><Status value={j.status} label={t(`status.${j.status}`)} /></td></tr>)}</tbody>
          </table></div>
        </Panel>
      )}
    </div>
  );
}
