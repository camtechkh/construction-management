import { notFound } from "next/navigation";
import { Changes } from "@/components/shared/changes";
import { Details, PageHeader, Panel } from "@/components/shared/page-header";
import { idOf } from "@/components/shared/record-page";
import { requirePage } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { prisma } from "@/lib/prisma";
import { formatDateTime } from "@/lib/utils";
import { entityName } from "@/modules/lists";
import { describe } from "@/modules/record-view";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage("audit.view");
  const [t, id] = [await getT(), await idOf(params)];
  const log = await prisma.auditLog.findUnique({ where: { id }, include: { user: true } });
  if (!log) notFound();
  const [before, after] = await Promise.all([describe(log.entityType, log.oldData, user, t), describe(log.entityType, log.newData, user, t)]);
  return (
    <div className="space-y-4">
      <PageHeader title={`${t(`action.${log.action}`)}: ${entityName(t, log.entityType)} ${log.entityLabel ?? ""}`} back={{ href: "/audit-logs", label: t("nav.audit") }} />
      <Panel><Details rows={[[t("f.time"), formatDateTime(log.createdAt)], [t("f.user"), log.user?.name], [t("f.ipAddress"), log.ipAddress]]} /></Panel>
      <Changes type={log.entityType} before={before} after={after} t={t} words={[t("before"), t("after")]} />
    </div>
  );
}
