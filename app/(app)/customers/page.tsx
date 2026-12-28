import { Contact } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { Fields } from "@/components/fields";
import { FilterBar } from "@/components/filter-bar";
import Link from "@/components/link";
import { ExportBar, PageHeader, PAGE_SIZE, Pager, Table } from "@/components/ui";
import { createRecord } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { fieldsForNew } from "@/lib/fields";
import { day, num, usd } from "@/lib/format";
import { getT, pageTitle } from "@/lib/i18n";
import { listCustomers } from "@/lib/lists";
import { readSearch, type Search } from "@/lib/params";

export const generateMetadata = pageTitle("អតិថិជន");

export default async function Customers({ searchParams }: { searchParams: Search }) {
  const [t] = await Promise.all([getT(), requireUser()]);
  const { params, page } = await readSearch(searchParams, ["q", "status", "from", "to"]);
  const rows = await listCustomers(params, PAGE_SIZE, (page - 1) * PAGE_SIZE);
  const total = rows[0]?.total ?? 0;
  return (
    <>
      <PageHeader icon={Contact} title={t("អតិថិជន")} sub={t("{0} កំណត់ត្រា", num(total))}>
        <ExportBar kind="customers" params={params} />
      </PageHeader>
      <FilterBar
        path="/customers"
        params={params}
        filters={[
          { type: "text", name: "q", label: t("ឈ្មោះ, កូដ, លេខទូរស័ព្ទ") },
          { type: "select", name: "status", label: t("ស្ថានភាព"), options: [["owing", t("នៅជំពាក់")]] },
          { type: "date", name: "from", label: t("បញ្ចូលពីថ្ងៃ") },
          { type: "date", name: "to", label: t("ដល់ថ្ងៃ") },
        ]}
      />
      <div className="space-y-6">
        <Table empty={!rows.length && t("មិនទាន់មានអតិថិជនទេ។")}>
          <thead>
            <tr><th>{t("ឈ្មោះអតិថិជន")}</th><th className="hidden sm:table-cell">{t("លេខទូរស័ព្ទ")}</th><th className="n hidden md:table-cell">{t("វិក្កយបត្រ")}</th><th className="n hidden sm:table-cell">{t("ទិញសរុប")}</th><th className="n">{t("នៅជំពាក់")}</th><th className="hidden lg:table-cell">{t("ថ្ងៃបញ្ចូល")}</th></tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id}>
                <td><Link className="link" href={`/customers/${c.id}`}>{c.name}</Link><span className="block text-sm text-soft">{c.code}</span></td>
                <td className="hidden sm:table-cell">{c.phone}</td>
                <td className="n hidden md:table-cell">{num(c.invoices)}</td>
                <td className="n hidden sm:table-cell">{usd(c.bought)}</td>
                <td className={`n ${c.owed > 0 ? "font-medium text-bad" : ""}`}>{usd(c.owed)}</td>
                <td className="hidden whitespace-nowrap lg:table-cell">{day(c.added)}</td>
              </tr>
            ))}
          </tbody>
        </Table>
        <Pager path="/customers" params={params} page={page} total={total} />
        <section className="card">
          <h2 className="mb-3">{t("បន្ថែមអតិថិជន")}</h2>
          <ActionForm action={createRecord.bind(null, "customer")} submit={t("រក្សាទុក")}>
            <Fields fields={fieldsForNew("customer")} />
          </ActionForm>
        </section>
      </div>
    </>
  );
}
