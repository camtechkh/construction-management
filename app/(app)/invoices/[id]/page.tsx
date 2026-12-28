import { randomUUID } from "node:crypto";
import { Receipt } from "lucide-react";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { ChangeForm, Fold } from "@/components/change-form";
import { Fields } from "@/components/fields";
import Link from "@/components/link";
import { Thumb } from "@/components/photo";
import { Badge, Details, ExportBar, PageHeader, Table } from "@/components/ui";
import { saveCash } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { fieldsFor } from "@/lib/fields";
import { day, INVOICE_STATUS, invoiceStatus, METHOD, num, today, usd } from "@/lib/format";
import { getT, pageTitle } from "@/lib/i18n";
import { readId, type IdParams } from "@/lib/params";

export const generateMetadata = pageTitle("វិក្កយបត្រ");

export default async function Invoice({ params }: IdParams) {
  const [t, user, id] = await Promise.all([getT(), requireUser(), readId(params)]);
  const [[i], lines, payments] = await Promise.all([
    query(
      `SELECT i.*, x.subtotal, x.vat, x.total, x.paid, c.name AS customer, c.phone, c.address, u.name AS seller
       FROM invoices i JOIN invoice_totals x ON x.id = i.id JOIN users u ON u.id = i.created_by LEFT JOIN customers c ON c.id = i.customer_id
       WHERE i.id = $1 AND NOT i.voided`,
      [id],
    ),
    query(
      `SELECT v.*, m.code, m.name, m.unit, m.brand, m.spec, m.photo_id FROM movements v JOIN materials m ON m.id = v.material_id
       WHERE v.invoice_id = $1 AND NOT v.voided ORDER BY v.id`,
      [id],
    ),
    query("SELECT m.*, u.name AS user_name FROM cash m JOIN users u ON u.id = m.created_by WHERE m.invoice_id = $1 AND NOT m.voided ORDER BY m.date, m.id", [id]),
  ]);
  if (!i) notFound();
  const status = INVOICE_STATUS[invoiceStatus({ total: i.total, paid: i.paid })];
  const owed = Math.round((i.total - i.paid) * 100) / 100;
  const sums: [string, string, string?][] = [
    [t("សរុបទំនិញ"), usd(i.subtotal)],
    ...(i.discount ? ([[t("បញ្ចុះតម្លៃ"), usd(-i.discount)]] as [string, string][]) : []),
    ...(i.vat_rate ? ([[t("អាករ VAT {0}%", i.vat_rate), usd(i.vat)]] as [string, string][]) : []),
    [t("សរុបត្រូវបង់"), usd(i.total), "text-lg"],
    [t("បានបង់"), usd(i.paid), "text-ok"],
    [t("នៅជំពាក់"), usd(owed), owed > 0 ? "text-bad" : ""],
  ];
  return (
    <>
      <PageHeader icon={Receipt} title={i.code} sub={<><Badge tone={status.tone}>{t(status.label)}</Badge></>}>
        <ExportBar kind="invoice" params={{ id: String(id) }} />
      </PageHeader>
      <div className="space-y-6">
        <div className="card">
          <Details
            items={[
              [t("អតិថិជន"), i.customer_id ? <Link key="c" className="link" href={`/customers/${i.customer_id}`}>{i.customer}</Link> : t("អតិថិជនទូទៅ")],
              [t("លេខទូរស័ព្ទ"), i.phone],
              [t("អាសយដ្ឋាន"), i.address],
              [t("កាលបរិច្ឆេទ"), day(i.date)],
              [t("ថ្ងៃត្រូវបង់ប្រាក់"), i.due_date && day(i.due_date)],
              [t("អ្នកលក់"), i.seller],
              [t("កំណត់ចំណាំ"), i.note],
            ]}
          />
        </div>

        <Table>
          <thead>
            <tr><th>{t("ទំនិញ")}</th><th className="n">{t("ចំនួន")}</th><th className="n hidden sm:table-cell">{t("តម្លៃឯកតា ($)")}</th><th className="n">{t("សរុប")}</th><th /></tr>
          </thead>
          <tbody>
            {lines.map((v) => (
              <tr key={v.id}>
                <td>
                  <div className="flex gap-3">
                    <Thumb id={v.photo_id} kind="material" className="hidden size-11 sm:grid" />
                    <div><Link className="link" href={`/materials/${v.material_id}`}>{v.name}</Link><span className="block text-sm text-soft">{[v.code, v.brand, v.spec].filter(Boolean).join(", ")}</span></div>
                  </div>
                </td>
                <td className="n">{num(-v.delta)} {v.unit}</td>
                <td className="n hidden sm:table-cell">${num(v.unit_price, 4)}</td>
                <td className="n font-medium">{usd(-v.delta * v.unit_price)}</td>
                <td className="text-right"><Link className="link" href={`/movements/${v.id}`}>{t("កែ")}</Link></td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t border-line">
            {sums.map(([label, value, tone]) => (
              <tr key={label} className="font-medium">
                <td className="text-right" colSpan={2}>{label}</td>
                <td className="hidden sm:table-cell" />
                <td className={`n font-semibold ${tone ?? ""}`}>{value}</td>
                <td />
              </tr>
            ))}
          </tfoot>
        </Table>

        <section>
          <h2 className="mb-2">{t("ការបង់ប្រាក់")}</h2>
          <Table empty={!payments.length && t("មិនទាន់មានការបង់ប្រាក់ទេ។")}>
            <thead><tr><th>{t("កាលបរិច្ឆេទ")}</th><th>{t("វិធីបង់ប្រាក់")}</th><th className="hidden sm:table-cell">{t("អ្នកបញ្ចូល")}</th><th className="n">{t("ចំនួនប្រាក់ ($)")}</th><th /></tr></thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="whitespace-nowrap">{day(p.date)}</td>
                  <td>{t(METHOD[p.method])}{p.note && <span className="block text-sm text-soft">{p.note}</span>}</td>
                  <td className="hidden sm:table-cell">{p.user_name}</td>
                  <td className="n font-medium text-ok">{usd(p.amount)}</td>
                  <td className="text-right"><Link className="link" href={`/cash/${p.id}`}>{t("កែ")}</Link></td>
                </tr>
              ))}
            </tbody>
          </Table>
        </section>

        {owed > 0 && (
          <section className="card">
            <h2 className="mb-3">{t("ទទួលប្រាក់ពីអតិថិជន")}</h2>
            <ActionForm key={i.paid} action={saveCash.bind(null, "income", id)} submit={t("រក្សាទុកការបង់ប្រាក់")}>
              <input type="hidden" name="slip_id" value={randomUUID()} />
              <Fields fields={fieldsFor("cash", { invoice_id: id })} values={{ date: today(), amount: owed, method: "cash" }} />
            </ActionForm>
          </section>
        )}

        <Fold title={t("កែវិក្កយបត្រ")}>
          <ChangeForm user={user} entity="invoice" id={id} action="update" submit={t("រក្សាទុក")}>
            <Fields fields={fieldsFor("invoice")} values={i} prefix="edit-" />
          </ChangeForm>
        </Fold>
        <Fold title={t("លុបវិក្កយបត្រនេះ")}>
          <p>{t("ទំនិញទាំងអស់ក្នុងវិក្កយបត្រនេះ នឹងត្រឡប់ចូលស្តុកវិញ។")}</p>
          <ChangeForm user={user} entity="invoice" id={id} action="delete" submit={t("លុបវិក្កយបត្រនេះ")} />
        </Fold>
      </div>
    </>
  );
}
