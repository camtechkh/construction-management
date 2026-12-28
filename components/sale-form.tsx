"use client";

import { Plus, X } from "lucide-react";
import { useState } from "react";
import { saveInvoice } from "@/lib/actions";
import { METHOD, num, usd } from "@/lib/format";
import { ActionForm } from "./action-form";
import { DateInput } from "./date-input";
import { useT } from "./i18n";
import { Picker, type Option } from "./picker";

export type Goods = Option & { unit: string; qty: number; price: number | null };
type Line = { key: number; goods: Goods | null; qty: string; price: string };

const cents = (n: number) => Math.round(n * 100) / 100;

export function SaleForm({ goods, customers, today, initial, customer: first }: { goods: Goods[]; customers: Option[]; today: string; initial?: number; customer?: number }) {
  const t = useT();
  const start = goods.find((g) => g.id === initial) ?? null;
  const [lines, setLines] = useState<Line[]>([{ key: 0, goods: start, qty: "", price: String(start?.price ?? "") }]);
  const [customer, setCustomer] = useState<Option | null>(customers.find((c) => c.id === first) ?? null);
  const [isNew, setIsNew] = useState(false);
  const [discount, setDiscount] = useState("");
  const [vat, setVat] = useState("");
  const [paid, setPaid] = useState("");
  // One id per sale: if the same sale is ever sent twice, the database refuses the copy.
  const [slipId] = useState(() => crypto.randomUUID());

  const set = (key: number, change: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...change } : l)));
  const amount = (l: Line) => cents(Number(l.qty) * Number(l.price));
  const subtotal = cents(lines.reduce((n, l) => n + amount(l), 0));
  const net = subtotal - Number(discount);
  const tax = cents((net * Number(vat)) / 100);
  const total = cents(net + tax);

  return (
    <ActionForm
      action={(state, form) => {
        form.set("slip_id", slipId);
        return saveInvoice(state, form);
      }}
      submit={t("រក្សាទុកវិក្កយបត្រ")}
    >
      <section className="card">
        <h2 className="mb-3">{t("ទំនិញ")}</h2>
        <ul className="space-y-4">
          {lines.map((l) => (
            <li key={l.key} className="grid grid-cols-2 items-end gap-2 border-b border-line pb-4 lg:flex">
              <div className="col-span-2 min-w-0 lg:flex-1">
                <Picker
                  label={t("ទំនិញ")}
                  options={goods.filter((g) => g.id === l.goods?.id || !lines.some((o) => o.goods?.id === g.id))}
                  value={l.goods}
                  onChange={(o) => set(l.key, { goods: o as Goods, price: String((o as Goods).price ?? "") })}
                  placeholder={t("វាយឈ្មោះ ឬលេខកូដ")}
                />
                <input type="hidden" name="material_id" value={l.goods?.id ?? ""} />
              </div>
              <label className="min-w-0 text-sm text-soft lg:w-32">
                {t("ចំនួន")}{l.goods && ` (${l.goods.unit})`}
                <input name="qty" type="number" inputMode="decimal" step="any" min={0.001} max={l.goods?.qty} required value={l.qty} onChange={(e) => set(l.key, { qty: e.target.value })} className="input text-ink" />
              </label>
              <label className="min-w-0 text-sm text-soft lg:w-32">
                {t("តម្លៃលក់ ($)")}
                <input name="unit_price" type="number" inputMode="decimal" step="any" min={0} required value={l.price} onChange={(e) => set(l.key, { price: e.target.value })} className="input text-ink" />
              </label>
              <p className="flex min-h-11 items-center font-semibold tabular-nums lg:w-28 lg:justify-end">{usd(amount(l))}</p>
              <button type="button" className="btn justify-self-end" aria-label={t("ដកជួរនេះចេញ")} disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((o) => o.key !== l.key))}>
                <X aria-hidden />
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="btn mt-4" onClick={() => setLines((ls) => [...ls, { key: Math.max(...ls.map((l) => l.key)) + 1, goods: null, qty: "", price: "" }])}>
          <Plus aria-hidden /> {t("បន្ថែមទំនិញមួយជួរទៀត")}
        </button>
      </section>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section className="card space-y-4">
          <h2>{t("អតិថិជន")}</h2>
          {isNew ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <div><label className="label" htmlFor="new_customer">{t("ឈ្មោះអតិថិជន")} <span className="text-bad">*</span></label><input id="new_customer" name="new_customer" required maxLength={200} className="input" /></div>
              <div><label className="label" htmlFor="new_phone">{t("លេខទូរស័ព្ទ")}</label><input id="new_phone" name="new_phone" type="tel" maxLength={50} className="input" /></div>
            </div>
          ) : (
            <div>
              <Picker label={t("អតិថិជន")} options={customers} value={customer} onChange={setCustomer} placeholder={t("អតិថិជនទូទៅ")} />
              <input type="hidden" name="customer_id" value={customer?.id ?? ""} />
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn" onClick={() => { setIsNew(!isNew); setCustomer(null); }}>{isNew ? t("ជ្រើសរើសពីបញ្ជី") : t("អតិថិជនថ្មី")}</button>
            {customer && <button type="button" className="btn" onClick={() => setCustomer(null)}><X aria-hidden /> {t("ដកចេញ")}</button>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label" htmlFor="date">{t("កាលបរិច្ឆេទ")} <span className="text-bad">*</span></label><DateInput id="date" name="date" required defaultValue={today} /></div>
            <div><label className="label" htmlFor="due_date">{t("ថ្ងៃត្រូវបង់ប្រាក់")}</label><DateInput id="due_date" name="due_date" /></div>
          </div>
          <div><label className="label" htmlFor="note">{t("កំណត់ចំណាំ")}</label><textarea id="note" name="note" rows={2} className="input" /></div>
        </section>

        <section className="card space-y-4">
          <h2>{t("ការបង់ប្រាក់")}</h2>
          <div className="grid grid-cols-2 gap-4">
            <div><label className="label" htmlFor="discount">{t("បញ្ចុះតម្លៃ ($)")}</label><input id="discount" name="discount" type="number" inputMode="decimal" step="any" min={0} value={discount} onChange={(e) => setDiscount(e.target.value)} className="input" /></div>
            <div><label className="label" htmlFor="vat_rate">{t("អាករ VAT (%)")}</label><input id="vat_rate" name="vat_rate" type="number" inputMode="decimal" step="any" min={0} max={100} value={vat} onChange={(e) => setVat(e.target.value)} className="input" /></div>
          </div>
          <dl className="space-y-1 rounded-md bg-paper p-4 tabular-nums">
            <Sum label={t("សរុបទំនិញ")} value={usd(subtotal)} />
            {Number(discount) > 0 && <Sum label={t("បញ្ចុះតម្លៃ")} value={usd(-Number(discount))} />}
            {Number(vat) > 0 && <Sum label={t("អាករ VAT {0}%", num(Number(vat)))} value={usd(tax)} />}
            <div className="border-t border-line pt-1 text-xl font-semibold"><Sum label={t("សរុបត្រូវបង់")} value={usd(total)} /></div>
            <Sum label={t("នៅជំពាក់")} value={usd(cents(total - Number(paid)))} />
          </dl>
          <div className="grid grid-cols-2 gap-4">
            <div><label className="label" htmlFor="paid">{t("ប្រាក់បានបង់ ($)")}</label><input id="paid" name="paid" type="number" inputMode="decimal" step="any" min={0} value={paid} onChange={(e) => setPaid(e.target.value)} className="input" /></div>
            <div>
              <label className="label" htmlFor="method">{t("វិធីបង់ប្រាក់")}</label>
              <select id="method" name="method" className="input">{Object.entries(METHOD).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}</select>
            </div>
          </div>
          <button type="button" className="btn" disabled={!(total > 0)} onClick={() => setPaid(String(total))}>{t("បង់គ្រប់ចំនួន")}</button>
        </section>
      </div>
    </ActionForm>
  );
}

function Sum({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between gap-4"><dt>{label}</dt><dd>{value}</dd></div>;
}
