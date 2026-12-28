"use client";

import Link from "next/link";
import { Ban, Check, Pencil, Send, Undo2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { errorText, useT } from "@/components/shared/i18n";
import { ReasonDialog } from "@/components/shared/reason-dialog";
import { Button } from "@/components/ui/button";
import { offline } from "@/lib/errors";
import { cancelDocumentAction, decideAction, reverseDocumentAction, submitDocumentAction } from "@/modules/actions";
import type { DocKey } from "@/types/defs";

type Props = { type: DocKey; id: string; route: string; can: { edit: boolean; submit: boolean; cancel: boolean; askCancel: boolean; reverse: boolean; askReverse: boolean } };

export function DocumentActions({ type, id, route, can }: Props) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState<"cancel" | "reverse" | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    const r = await submitDocumentAction(type, id).catch(offline);
    setBusy(false);
    if (r.ok) toast.success(t("msg.sent")); else toast.error(errorText(t, r));
    router.refresh();
  };
  return (
    <>
      {can.edit && <Button asChild variant="outline" className="h-10"><Link href={`${route}/${id}/edit`}><Pencil /> {t("edit")}</Link></Button>}
      {can.submit && <Button className="h-10" disabled={busy} onClick={submit}><Send /> {t("submitForApproval")}</Button>}
      {(can.cancel || can.askCancel) && <Button variant="outline" className="h-10 text-destructive" onClick={() => setOpen("cancel")}><Ban /> {t(can.askCancel ? "askCancel" : "cancelDocument")}</Button>}
      {(can.reverse || can.askReverse) && <Button variant="outline" className="h-10 text-destructive" onClick={() => setOpen("reverse")}><Undo2 /> {t(can.askReverse ? "askReverse" : "reverse")}</Button>}
      {open === "cancel" && <ReasonDialog title={t("cancelDocument")} text={t("confirmCancel")} button={t(can.askCancel ? "sendRequest" : "cancelDocument")} danger reason="required" onClose={() => setOpen(null)} run={(r) => cancelDocumentAction(type, id, r)} />}
      {open === "reverse" && <ReasonDialog title={t("reverse")} text={t("confirmReverse")} button={t(can.askReverse ? "sendRequest" : "reverse")} danger reason="required" onClose={() => setOpen(null)} run={(r) => reverseDocumentAction(type, id, r)} />}
    </>
  );
}

/** The administrator's decision. Approving one's own document takes a reason and is recorded as an override. */
export function ApprovalPanel({ approvalId, own, quantities }: { approvalId: string; own: boolean; quantities?: { id: string; name: string; asked: string }[] }) {
  const t = useT();
  const [open, setOpen] = useState<"approve" | "reject" | null>(null);
  const [given, setGiven] = useState<Record<string, string>>(() => Object.fromEntries((quantities ?? []).map((q) => [q.id, q.asked])));
  return (
    <section className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#e8c88f] bg-[#fdf3df] p-4 print:hidden">
      <p className="font-medium text-warn">{t(own ? "approval.own" : "approval.waiting")}</p>
      <div className="flex gap-2">
        <Button className="h-10 bg-ok hover:bg-ok/90" onClick={() => setOpen("approve")}><Check /> {t("approve")}</Button>
        <Button variant="destructive" className="h-10" onClick={() => setOpen("reject")}><X /> {t("reject")}</Button>
      </div>
      {open === "approve" && (
        <ReasonDialog title={t("approve")} text={t(own ? "override.text" : "confirmApprove")} button={t("approve")} reason={own ? "required" : "optional"} reasonLabel={t(own ? "override.reason" : "f.comment")} success={t("msg.approved")} onClose={() => setOpen(null)} run={(comment) => decideAction({ approvalId, approve: true, comment, override: own, approvedQty: quantities && given })}>
          {quantities && (
            <div className="max-h-64 space-y-2 overflow-y-auto">
              {quantities.map((q) => (
                <label key={q.id} className="flex items-center justify-between gap-3"><span>{q.name}</span><input inputMode="decimal" className="field w-28 text-right" aria-label={`${t("f.approvedQty")} ${q.name}`} value={given[q.id]} onChange={(e) => setGiven((g) => ({ ...g, [q.id]: e.target.value }))} /></label>
              ))}
            </div>
          )}
        </ReasonDialog>
      )}
      {open === "reject" && <ReasonDialog title={t("reject")} text={t("confirmReject")} button={t("reject")} danger reason="required" success={t("msg.rejected")} onClose={() => setOpen(null)} run={(comment) => decideAction({ approvalId, approve: false, comment })} />}
    </section>
  );
}
