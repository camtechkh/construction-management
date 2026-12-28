import { notFound } from "next/navigation";
import { PrintView } from "@/components/print/print-view";
import { orNotFound } from "@/components/shared/document-view";
import { cellText, numeric } from "@/components/tables/data-table";
import { requirePage } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { goOf, letterhead } from "@/lib/paper";
import { formatDate, formatMoney } from "@/lib/utils";
import { loadDocument } from "@/modules/document-view";
import { DOCS } from "@/modules/documents";
import type { DocKey } from "@/types/defs";

export default async function Page({ params, searchParams }: { params: Promise<{ type: string; id: string }>; searchParams: Promise<{ go?: string }> }) {
  const user = await requirePage();
  const [t, { type, id }, { go }] = [await getT(), await params, await searchParams];
  if (!Object.hasOwn(DOCS, type) || type === "EDIT_REQUEST") notFound();
  const [v, head] = await Promise.all([orNotFound(loadDocument(type as DocKey, id, user, t)), letterhead(t)]);
  const notes = v.doc.notes ? `${t("f.notes")}: ${v.doc.notes}` : undefined;
  // Paper that is not approved says so, so a draft can never pass for the real thing.
  const done = ["APPROVED", "POSTED", "PARTIALLY_RECEIVED", "RECEIVED", "PARTIALLY_ISSUED", "FULFILLED"].includes(v.status);
  const items = v.columns.length > 0;
  const columns = [{ label: t("f.no"), right: true }, ...v.columns.map((c) => ({ label: c.label, right: numeric(c) }))];
  return (
    <PrintView
      {...head} go={goOf(go)} file={v.doc.docNo}
      paper={{
        title: t(`doc.${type}`), sub: `${t("f.docNo")} ${v.doc.docNo} · ${formatDate(v.doc.docDate)}${done ? "" : ` · ${t(v.statusKey)}`}`, notes, signatures: v.def.signatures.map((s) => t(s)),
        info: [...v.header.filter((h) => h.label !== t("f.docDate") && h.label !== t("f.notes")).map((h): [string, string] => [h.label, h.value]), ...(items ? [] : v.totals)],
        sections: [items ? { columns, rows: v.rows.map((r, i) => [String(i + 1), ...v.columns.map((c) => (c.type === "money" ? (r.cells[c.key] === null ? "" : formatMoney(r.cells[c.key] as number, v.currency)) : cellText(c, r.cells[c.key], t)))]), totals: v.totals } : { columns: [], rows: [] }],
      }}
    />
  );
}
