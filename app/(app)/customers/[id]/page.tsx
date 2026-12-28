import { Contact, ShoppingCart } from "lucide-react";
import { notFound } from "next/navigation";
import { ChangeForm, Fold } from "@/components/change-form";
import { Fields } from "@/components/fields";
import { InvoiceTable } from "@/components/invoice-table";
import Link from "@/components/link";
import { Details, ExportBar, PageHeader, Totals } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { fieldsFor } from "@/lib/fields";
import { usd } from "@/lib/format";
import { getT, pageTitle } from "@/lib/i18n";
import { listCustomers, listInvoices } from "@/lib/lists";
import { readId, type IdParams } from "@/lib/params";

export const generateMetadata = pageTitle("អតិថិជន");

export default async function Customer({ params }: IdParams) {
  const [t, user, id] = await Promise.all([getT(), requireUser(), readId(params)]);
  const [[c], invoices] = await Promise.all([listCustomers({ id: String(id) }, 1, 0), listInvoices({ customer: String(id) }, 50, 0)]);
  if (!c) notFound();
  return (
    <>
      <PageHeader icon={Contact} title={c.name} sub={c.code}>
        <ExportBar kind="invoices" params={{ customer: String(id) }} />
        <Link className="btn btn-main" href={`/invoices/new?c=${id}`}><ShoppingCart aria-hidden /> {t("លក់ទំនិញ")}</Link>
      </PageHeader>
      <Totals items={[[t("ទិញសរុប"), usd(c.bought)], [t("បានបង់"), usd(c.bought - c.owed)], [t("នៅជំពាក់"), usd(c.owed)]]} />
      <div className="space-y-6">
        <div className="card">
          <Details items={[[t("លេខទូរស័ព្ទ"), c.phone], [t("អាសយដ្ឋាន"), c.address], ["VAT TIN", c.tax_id], [t("កំណត់ចំណាំ"), c.note]]} />
        </div>
        <section>
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2>{t("វិក្កយបត្រ")}</h2>
            <Link className="link" href={`/invoices?customer=${id}`}>{t("មើលទាំងអស់")}</Link>
          </div>
          <InvoiceTable rows={invoices} hideCustomer />
        </section>
        <Fold title={t("កែព័ត៌មាន")}>
          <ChangeForm user={user} entity="customer" id={id} action="update" submit={t("រក្សាទុក")}>
            <Fields fields={fieldsFor("customer")} values={c} />
          </ChangeForm>
        </Fold>
        <Fold title={t("លុបអតិថិជននេះ")}>
          <p>{t("វិក្កយបត្រចាស់ៗនៅរក្សាទុកដដែល។")}</p>
          <ChangeForm user={user} entity="customer" id={id} action="delete" submit={t("លុបអតិថិជននេះ")} />
        </Fold>
      </div>
    </>
  );
}
