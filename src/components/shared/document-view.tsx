import Link from "next/link";
import { ArrowRight, Printer } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { DataTable } from "@/components/tables/data-table";
import { Button } from "@/components/ui/button";
import { AppError } from "@/lib/errors";
import { can, type SessionUser } from "@/lib/permissions";
import type { T } from "@/lib/translate";
import { formatDateTime } from "@/lib/utils";
import { loadDocument, NEXT } from "@/modules/document-view";
import { DOCS } from "@/modules/documents";
import { HANDLERS } from "@/modules/handlers";
import type { DocKey } from "@/types/defs";
import { Attachments } from "./attachments";
import { ApprovalPanel, DocumentActions } from "./document-actions";
import { Details, PageHeader, Panel } from "./page-header";
import { Status } from "./status";

export async function orNotFound<X>(p: Promise<X>): Promise<X> {
  return p.catch((e) => {
    if (e instanceof AppError && e.code === "NOT_FOUND") notFound();
    if (e instanceof AppError && e.code === "FORBIDDEN") redirect("/no-access");
    throw e;
  });
}

const PLANS = ["PURCHASE_REQUEST", "PURCHASE_ORDER", "STOCK_RESERVATION"];

export async function DocumentView({ type, id, user, t, back }: { type: DocKey; id: string; user: SessionUser; t: T; back?: { href: string; label: string } }) {
  const v = await orNotFound(loadDocument(type, id, user, t));
  const { def, doc } = v;
  const mine = doc.createdById === user.id;
  const admin = can(user, "approval.decide");
  const open = ["DRAFT", "REJECTED"].includes(v.status);
  const plan = PLANS.includes(type) && ["APPROVED", "PARTIALLY_ISSUED"].includes(v.status);
  const undo = !!def.reversible && !!HANDLERS[type as "EXPENSE"].reverse && v.status === (type === "JOURNAL_ENTRY" ? "POSTED" : "APPROVED") && !(type === "JOURNAL_ENTRY" && (doc.referenceType !== "JOURNAL_ENTRY" || doc.reversalOfId));
  const next = (NEXT[type] ?? []).filter((n) => n.when(doc) && can(user, DOCS[n.type].create));
  return (
    <>
      <PageHeader title={<>{t(`doc.${type}`)} {doc.docNo} <Status value={v.status} label={t(v.statusKey)} /></>} back={back ?? { href: def.route, label: t(`doc.${type}.list`) }} note={<>{t("madeBy")}: {v.made}{v.approved && <><br />{t("approvedBy")}: {v.approved}</>}</>}>
        {next.map((n) => <Button key={n.type} asChild className="h-10"><Link href={`${DOCS[n.type].route}/new?${n.field}=${id}`}>{t(`doc.${n.type}`)} <ArrowRight /></Link></Button>)}
        <DocumentActions
          type={type} id={id} route={def.route}
          can={{ edit: open && (mine || admin) && can(user, def.create), submit: open && (mine || admin), cancel: ((open || v.status === "PENDING") && (mine || admin)) || (plan && admin), askCancel: plan && !admin, reverse: undo && admin, askReverse: undo && !admin && type !== "JOURNAL_ENTRY" }}
        />
        <Button asChild variant="outline" className="h-10"><Link href={`/print/doc/${type}/${id}`}><Printer /> {t("print")} / PDF</Link></Button>
      </PageHeader>
      {v.pending && admin && <ApprovalPanel approvalId={v.pending.id} own={v.pending.submittedById === user.id} quantities={type === "STOCK_RESERVATION" ? v.rows.filter((_, i) => doc.items[i].materialId).map((r) => ({ id: r.id, name: String(r.cells.item), asked: String(r.cells.quantity) })) : undefined} />}
      <div className="space-y-4">
        <Panel><Details rows={v.header.map((h) => [h.label, h.href ? <Link key={h.label} href={h.href} className="link">{h.value}</Link> : h.value])} /></Panel>
        {v.columns.length > 0 && <DataTable simple t={t} params={{}} path="" list={{ key: type, title: "", columns: v.columns, rows: v.rows, total: v.rows.length, page: 1, pageSize: 500 }} />}
        {v.totals.length > 0 && (
          <dl className="ml-auto w-full max-w-sm rounded-lg border bg-card p-4">
            {v.totals.map(([k, x], i) => <div key={k} className="flex justify-between gap-6 border-b py-1 last:border-0"><dt>{k}</dt><dd className={`tabular-nums ${i === v.totals.length - 1 || k === t("f.total") ? "font-semibold" : ""}`}>{x}</dd></div>)}
          </dl>
        )}
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title={t("approvalHistory")}>
            {v.approvals.length ? (
              <ol className="space-y-3">
                {v.approvals.flatMap((a) => a.history).sort((a, b) => a.actionDate.getTime() - b.actionDate.getTime()).map((h) => (
                  <li key={h.id} className="border-l-2 pl-3"><p><strong className="font-medium">{t(`approvalAction.${h.action}`)}</strong> · {h.actionBy.name} · {formatDateTime(h.actionDate)}</p>{h.comment && <p className="text-muted-foreground">{h.comment}</p>}</li>
                ))}
              </ol>
            ) : <p className="text-muted-foreground">{t("notSubmitted")}</p>}
            {v.journals.length > 0 && <p className="mt-3 border-t pt-3">{t("doc.JOURNAL_ENTRY")}: {v.journals.map((j) => <Link key={j.id} href={`/accounting/journals/${j.id}`} className="link mr-3">{j.docNo}</Link>)}</p>}
          </Panel>
          <Panel title={t("attachments")}><Attachments files={v.attachments} entityType={type} entityId={id} canAdd={can(user, "attachment.upload")} canDelete={admin} /></Panel>
        </div>
      </div>
    </>
  );
}
