import { Receipt, ShoppingCart } from "lucide-react";
import { FilterBar } from "@/components/filter-bar";
import { InvoiceTable } from "@/components/invoice-table";
import Link from "@/components/link";
import { ExportBar, PageHeader, PAGE_SIZE, Pager, Totals } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { INVOICE_STATUS, num, usd } from "@/lib/format";
import { getT, pageTitle } from "@/lib/i18n";
import { customerOptions, listInvoices } from "@/lib/lists";
import { readSearch, type Search } from "@/lib/params";

export const generateMetadata = pageTitle("វិក្កយបត្រ");

export default async function Invoices({ searchParams }: { searchParams: Search }) {
  const [t] = await Promise.all([getT(), requireUser()]);
  const { params, page } = await readSearch(searchParams, ["q", "customer", "status", "from", "to"]);
  const [rows, customers] = await Promise.all([listInvoices(params, PAGE_SIZE, (page - 1) * PAGE_SIZE), customerOptions()]);
  const [first] = rows;
  const total = first?.total ?? 0;
  const status = Object.entries({ ...INVOICE_STATUS, owing: { label: "នៅជំពាក់" } });
  return (
    <>
      <PageHeader icon={Receipt} title={t("វិក្កយបត្រ")} sub={t("{0} កំណត់ត្រា", num(total))}>
        <ExportBar kind="invoices" params={params} />
        <Link className="btn btn-main" href="/invoices/new"><ShoppingCart aria-hidden /> {t("លក់ទំនិញ")}</Link>
      </PageHeader>
      <FilterBar
        path="/invoices"
        params={params}
        filters={[
          { type: "text", name: "q", label: t("លេខវិក្កយបត្រ, អតិថិជន") },
          { type: "select", name: "customer", label: t("អតិថិជន"), options: customers },
          { type: "select", name: "status", label: t("ស្ថានភាព"), options: status.map(([k, s]) => [k, t(s.label)]) },
          { type: "date", name: "from", label: t("ពីថ្ងៃ") },
          { type: "date", name: "to", label: t("ដល់ថ្ងៃ") },
        ]}
      />
      {first && <Totals items={[[t("សរុប"), usd(first.sum_total ?? 0)], [t("បានបង់"), usd(first.sum_paid ?? 0)], [t("នៅជំពាក់"), usd((first.sum_total ?? 0) - (first.sum_paid ?? 0))]]} />}
      <InvoiceTable rows={rows} />
      <Pager path="/invoices" params={params} page={page} total={total} />
    </>
  );
}
