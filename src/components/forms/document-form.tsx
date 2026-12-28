"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ReasonDialog } from "@/components/shared/reason-dialog";
import { errorText, useT } from "@/components/shared/i18n";
import { Button } from "@/components/ui/button";
import { formatMoney, formatNumber } from "@/lib/utils";
import { prefillAction, saveDocumentAction } from "@/modules/actions";
import { offline } from "@/lib/errors";
import { DOCS } from "@/modules/documents";
import type { Option } from "@/modules/lookups";
import type { DocKey, FieldDef } from "@/types/defs";
import { Field, startValues, type FormValues } from "./field";
import { FileInput, type Uploaded } from "./file-input";

type Line = { key: number; values: FormValues; options: Record<string, Option | null> };
type Props = {
  type: DocKey; id?: string; header: Record<string, unknown>; items?: Record<string, unknown>[]; rate: string;
  /** Administrators may approve at once, with a reason that is written down. */
  canApprove: boolean; canAttach: boolean;
};
const shown = (f: FieldDef, v: FormValues) => !f.hidden && (!f.showIf || f.showIf.in.includes(String(v[f.showIf.field] ?? "")));

export function DocumentForm({ type, id, header: first, items: firstItems, rate, canApprove, canAttach }: Props) {
  const t = useT();
  const router = useRouter();
  const def = DOCS[type];
  const next = useRef(1);
  const line = (from: Record<string, unknown> = {}): Line => ({ key: next.current++, values: startValues(def.items!, { exchangeRate: rate, ...from }), options: {} });
  const [header, setHeader] = useState(() => startValues(def.fields, { exchangeRate: rate, ...first }));
  // Keys for the first lines are fixed, so the server and the browser draw the same thing.
  const [lines, setLines] = useState<Line[]>(() => (def.items ? (firstItems?.length ? firstItems : [{}]).map((i, n) => ({ key: -n - 1, values: startValues(def.items!, { exchangeRate: rate, ...i }), options: {} })) : []));
  const [files, setFiles] = useState<Uploaded[]>([]);
  const [error, setError] = useState<{ text: string; field?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [approving, setApproving] = useState(false);
  const alert = useRef<HTMLParagraphElement>(null);

  const setHead = async (f: FieldDef, v: string | boolean) => {
    const changed = header[f.name] !== v;
    setHeader((o) => ({ ...o, [f.name]: v }));
    if (!f.prefill || !v || !changed) return;
    const p = await prefillAction(type, f.name, String(v)).catch(() => ({}) as Awaited<ReturnType<typeof prefillAction>>);
    if (p.header) setHeader((o) => ({ ...o, ...startValues(def.fields.filter((x) => p.header![x.name] !== undefined && p.header![x.name] !== null), p.header) }));
    if (p.items?.length) setLines(p.items.map(line));
  };
  const setLine = (key: number, f: FieldDef, v: string | boolean, option?: Option | null) =>
    setLines((all) => all.map((l) => {
      if (l.key !== key) return l;
      const values = { ...l.values, [f.name]: v };
      // The selling price of a material comes from its card, and can still be changed.
      if (f.name === "materialId" && option?.extra?.unitPrice && "unitPrice" in values && l.values.materialId !== v) values.unitPrice = String(option.extra.unitPrice);
      return { ...l, values, options: option === undefined ? l.options : { ...l.options, [f.name]: option } };
    }));

  const send = (mode: "draft" | "submit" | "approve", reason?: string) => saveDocumentAction({ type, id, header, items: def.items ? lines.map((l) => l.values) : undefined, attachments: files.map((f) => f.id), mode, reason });
  const save = async (mode: "draft" | "submit") => {
    setBusy(true);
    setError(null);
    const r = await send(mode).catch(offline);
    if (!r.ok) {
      setBusy(false);
      setError({ text: errorText(t, r), field: r.field });
      requestAnimationFrame(() => alert.current?.scrollIntoView({ block: "center", behavior: "smooth" }));
      return;
    }
    toast.success(t(mode === "draft" ? "msg.draft" : "msg.submitted", { no: r.no }));
    router.push(`${def.route}/${r.id}`);
  };

  const price = def.lineTotal?.price;
  const amount = (v: FormValues) => (price ? Number(v.quantity || 0) * Number(v[price] || 0) - Number(v.discount || 0) + Number(v.tax || 0) : 0);
  const currency = String(header.currency || "USD");
  const total = lines.reduce((a, l) => a + amount(l.values), 0) - (type === "CUSTOMER_INVOICE" ? Number(header.discount || 0) - Number(header.tax || 0) : 0);
  const sides = type === "JOURNAL_ENTRY" ? ["debit", "credit"].map((k) => lines.reduce((a, l) => a + Number(l.values[k] || 0) / (l.values.currency === "KHR" ? Number(l.values.exchangeRate) || 1 : 1), 0)) : null;
  const fail = (path: string) => (error?.field === path ? error.text : undefined);

  return (
    <form noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); save("submit"); }} className="space-y-4">
      <section className="rounded-lg border bg-card p-4">
        <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
          {def.fields.filter((f) => shown(f, header)).map((f) => <Field key={f.name} field={f} value={header[f.name]} onChange={(v) => setHead(f, v)} error={fail(f.name)} />)}
        </div>
      </section>

      {def.items && (
        <section className="space-y-3" aria-label={t("lines")}>
          {lines.map((l, n) => {
            const m = l.options.materialId?.extra;
            return (
              <fieldset key={l.key} className="rounded-lg border bg-card p-4">
                <div className="mb-3 flex items-center justify-between gap-2 border-b pb-2">
                  <legend className="float-left font-semibold">{t("line", { n: n + 1 })}</legend>
                  <span className="flex items-center gap-3">
                    {price && <span className="tabular-nums">{t("f.total")}: <strong>{formatMoney(amount(l.values), currency)}</strong></span>}
                    <Button type="button" variant="ghost" size="icon" aria-label={t("removeLine", { n: n + 1 })} disabled={lines.length === 1} onClick={() => setLines((a) => a.filter((x) => x.key !== l.key))}><Trash2 className="text-destructive" /></Button>
                  </span>
                </div>
                <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
                  {def.items!.filter((f) => shown(f, l.values)).map((f) => (
                    <Field
                      key={f.name} field={f} value={l.values[f.name]} onChange={(v, o) => setLine(l.key, f, v, o)} error={fail(`items.${n}.${f.name}`)} accessories={l.options.assignmentId?.extra?.accessories as string[] | undefined}
                      extra={f.name === "materialId" && m ? `${t("f.onHand")}: ${formatNumber(m.onHand as string)} · ${t("f.available")}: ${formatNumber(m.available as string)} ${m.unit}` : f.name === "physicalQty" && m ? `${t("f.systemQty")}: ${formatNumber(m.onHand as string)} ${m.unit}` : undefined}
                    />
                  ))}
                </div>
              </fieldset>
            );
          })}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button type="button" variant="outline" className="h-10" onClick={() => setLines((a) => [...a, line(a.at(-1) ? { itemType: a.at(-1)!.values.itemType } : {})])}><Plus /> {t("addLine")}</Button>
            {price && <p className="text-lg tabular-nums">{t("grandTotal")}: <strong>{formatMoney(total, currency)}</strong></p>}
            {sides && <p className={`text-lg tabular-nums ${Math.abs(sides[0] - sides[1]) > 0.004 ? "text-destructive" : ""}`}>{t("f.debit")}: <strong>{formatMoney(sides[0])}</strong> · {t("f.credit")}: <strong>{formatMoney(sides[1])}</strong></p>}
          </div>
        </section>
      )}

      {canAttach && <section className="rounded-lg border bg-card p-4"><FileInput files={files} onChange={setFiles} /></section>}
      {error && <p ref={alert} role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-destructive">{error.text}</p>}
      <div className="flex flex-wrap gap-2">
        <Button className="h-11" disabled={busy}>{t("submitForApproval")}</Button>
        {canApprove && <Button type="button" variant="outline" className="h-11" disabled={busy} onClick={() => setApproving(true)}>{t("submitAndApprove")}</Button>}
        <Button type="button" variant="outline" className="h-11" disabled={busy} onClick={() => save("draft")}>{t("saveDraft")}</Button>
        <Button type="button" variant="ghost" className="h-11" onClick={() => router.back()}>{t("cancel")}</Button>
      </div>
      {approving && (
        <ReasonDialog
          title={t("submitAndApprove")} text={t("override.text")} button={t("approve")} reason="required" reasonLabel={t("override.reason")} onClose={() => setApproving(false)}
          run={async (reason) => {
            const r = await send("approve", reason);
            if (!r.ok) setError({ text: errorText(t, r), field: r.field });
            return r;
          }}
          success={t("msg.approved")} done={(r) => router.push(`${def.route}/${(r as { id?: string }).id}`)}
        />
      )}
    </form>
  );
}
