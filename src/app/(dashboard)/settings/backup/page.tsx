import { Download } from "lucide-react";
import { BackupNow, RestoreButton } from "@/components/settings/data-tools";
import { PageHeader, Panel } from "@/components/shared/page-header";
import { Status } from "@/components/shared/status";
import { Button } from "@/components/ui/button";
import { requirePage } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { storageReady } from "@/lib/storage";
import { formatDateTime, formatNumber } from "@/lib/utils";

// Taking and putting back a backup can take longer than an ordinary page.
export const maxDuration = 300;

export default async function Page() {
  await requirePage("backup.manage");
  const [t, list, settings] = await Promise.all([getT(), prisma.backup.findMany({ orderBy: { createdAt: "desc" }, take: 100, include: { createdBy: true } }), getSettings()]);
  const stored = storageReady();
  return (
    <div className="space-y-4">
      <PageHeader title={t("tab.backup")}><RestoreButton label={t("backup.fromFile")} /><BackupNow stored={stored} /></PageHeader>
      <Panel><p>{stored ? t("backup.auto", { days: settings.backupRetentionDays }) : t("backup.noStorage")}</p><p className="mt-1 text-muted-foreground">{t("backup.secret")}</p></Panel>
      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="grid-table">
          <thead><tr><th>{t("f.time")}</th><th>{t("f.type")}</th><th>{t("f.fileName")}</th><th className="n">{t("backup.rows")}</th><th className="n">KB</th><th>{t("f.user")}</th><th>{t("f.status")}</th><th>{t("actions")}</th></tr></thead>
          <tbody>
            {list.map((b) => (
              <tr key={b.id}>
                <td className="whitespace-nowrap">{formatDateTime(b.createdAt)}</td><td>{t(`backup.${b.backupType}`)}</td><td>{b.fileName}</td><td className="n">{formatNumber(b.rowCount)}</td><td className="n">{formatNumber(b.fileSize / 1024, 0)}</td><td>{b.createdBy?.name}</td>
                <td><Status value={b.status} label={t(`status.${b.status}`)} />{b.message && <span className="block text-xs text-destructive">{t(`err.${b.message}`)}</span>}</td>
                <td>{b.status === "COMPLETED" && <span className="flex gap-1.5"><Button asChild size="icon-sm" variant="outline"><a href={`/api/backup/${b.id}`} download aria-label={`${t("backup.download")} ${b.fileName}`}><Download /></a></Button><RestoreButton id={b.id} label={t("backup.restore")} /></span>}</td>
              </tr>
            ))}
            {!list.length && <tr><td colSpan={8} className="py-10 text-center text-muted-foreground">{t("empty")}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
