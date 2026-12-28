import Link from "next/link";
import { notFound } from "next/navigation";
import { Changes } from "@/components/shared/changes";
import { ApprovalPanel, DocumentActions } from "@/components/shared/document-actions";
import { Details, PageHeader, Panel } from "@/components/shared/page-header";
import { idOf } from "@/components/shared/record-page";
import { Status } from "@/components/shared/status";
import { requirePage } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { can } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { formatDateTime } from "@/lib/utils";
import { DOCS } from "@/modules/documents";
import { entityName } from "@/modules/lists";
import { MASTERS } from "@/modules/masters";
import { describe } from "@/modules/record-view";
import type { DocKey } from "@/types/defs";

/** What a controller asked to change. The record itself stays as it was until the administrator agrees. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage("edit_request.create");
  const [t, id] = [await getT(), await idOf(params)];
  const r = await prisma.editRequest.findUnique({ where: { id }, include: { createdBy: true, approvedBy: true } });
  const admin = can(user, "approval.decide");
  if (!r || (!admin && r.createdById !== user.id)) notFound();
  const approval = await prisma.approvalRequest.findFirst({ where: { referenceType: "EDIT_REQUEST", referenceId: id }, orderBy: { submittedAt: "desc" } });
  const [before, after] = await Promise.all([describe(r.entityType, r.oldData, user, t), describe(r.entityType, r.proposedData, user, t)]);
  const isDoc = Object.hasOwn(DOCS, r.entityType);
  const route = isDoc ? DOCS[r.entityType as DocKey].route : MASTERS[r.entityType as "material"]?.route;
  const name = `${entityName(t, r.entityType)} ${r.entityLabel}`;
  const hasPage = isDoc || ["material", "equipment", "supplier", "customer", "project"].includes(r.entityType);
  return (
    <>
      <PageHeader title={<>{t(`requestKind.${r.requestKind}`)} {r.docNo} <Status value={r.status} label={t(`status.${r.status}`)} /></>} back={{ href: "/approvals/edit-requests", label: t("tab.editRequests") }}>
        <DocumentActions type="EDIT_REQUEST" id={id} route="/approvals/edit-requests" can={{ edit: false, submit: false, cancel: r.status === "PENDING" && r.createdById === user.id, askCancel: false, reverse: false, askReverse: false }} />
      </PageHeader>
      {admin && approval?.status === "PENDING" && <ApprovalPanel approvalId={approval.id} own={approval.submittedById === user.id} />}
      <div className="space-y-4">
        <Panel><Details rows={[[t("f.record"), route && hasPage ? <Link key="r" className="link" href={`${route}/${r.entityId}`}>{name}</Link> : name], [t("f.reason"), r.reason], [t("madeBy"), `${r.createdBy.name} · ${formatDateTime(r.createdAt)}`], [t("f.decidedBy"), r.approvedBy && `${r.approvedBy.name} · ${formatDateTime(r.approvedAt)}`], [t("f.comment"), approval?.reason]]} /></Panel>
        {(r.oldData || r.proposedData) && <Changes type={r.entityType} before={before} after={after} t={t} words={[t("before"), t("proposed")]} />}
      </div>
    </>
  );
}
