import { ArrowDownToLine, ArrowUpFromLine, PackagePlus, Wallet } from "lucide-react";
import { FilterBar } from "@/components/filter-bar";
import Link from "@/components/link";
import { Badge, ExportBar, PageHeader, PAGE_SIZE, Pager, Table, Totals } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { CASH_KIND, day, METHOD, num, usd } from "@/lib/format";
import { getT, pageTitle } from "@/lib/i18n";
import { categories, listCash } from "@/lib/lists";
import { readSearch, type Search } from "@/lib/params";

export const generateMetadata = pageTitle("ចំណូល ចំណាយ");

export default async function Cash({ searchParams }: { searchParams: Search }) {
  const [t] = await Promise.all([getT(), requireUser()]);
  const { params, page } = await readSearch(searchParams, ["q", "kind", "category", "method", "from", "to"]);
  const [rows, types] = await Promise.all([listCash(params, PAGE_SIZE, (page - 1) * PAGE_SIZE), categories("cash")]);
  const [first] = rows;
  const total = first?.total ?? 0;
  return (
    <>
      <PageHeader icon={Wallet} title={t("ចំណូល ចំណាយ")} sub={t("{0} កំណត់ត្រា", num(total))}>
        <ExportBar kind="cash" params={params} />
      </PageHeader>
      <div className="mb-4 flex flex-wrap gap-2">
        <Link className="btn btn-main" href="/cash/new?kind=income"><ArrowDownToLine aria-hidden /> {t("កត់ត្រាចំណូល")}</Link>
        <Link className="btn btn-main" href="/cash/new?kind=expense"><ArrowUpFromLine aria-hidden /> {t("កត់ត្រាចំណាយ")}</Link>
        <Link className="btn" href="/cash/new?kind=purchase"><PackagePlus aria-hidden /> {t("បង់ប្រាក់ទិញទំនិញ")}</Link>
      </div>
      <FilterBar
        path="/cash"
        params={params}
        filters={[
          { type: "text", name: "q", label: t("ឈ្មោះ, ប្រភេទ, លេខប័ណ្ណ") },
          { type: "select", name: "kind", label: t("មុខ"), options: Object.entries(CASH_KIND).map(([k, s]) => [k, t(s.label)]) },
          { type: "select", name: "category", label: t("ប្រភេទ"), options: types },
          { type: "select", name: "method", label: t("វិធីបង់ប្រាក់"), options: Object.entries(METHOD).map(([k, s]) => [k, t(s)]) },
          { type: "date", name: "from", label: t("ពីថ្ងៃ") },
          { type: "date", name: "to", label: t("ដល់ថ្ងៃ") },
        ]}
      />
      {first && <Totals items={[[t("ប្រាក់ចូល"), usd(first.sum_in)], [t("ប្រាក់ចេញ"), usd(first.sum_out)], [t("នៅសល់"), usd(first.sum_in - first.sum_out)]]} />}
      <Table empty={!rows.length && t("មិនទាន់មានចំណូល ចំណាយទេ។")}>
        <thead>
          <tr><th>{t("កាលបរិច្ឆេទ")}</th><th>{t("ប្រភេទ")}</th><th className="hidden md:table-cell">{t("បង់ដោយ / បង់ទៅ")}</th><th className="hidden lg:table-cell">{t("វិធីបង់ប្រាក់")}</th><th className="hidden lg:table-cell">{t("អ្នកបញ្ចូល")}</th><th className="n">{t("ចំនួនប្រាក់ ($)")}</th><th className="hidden sm:table-cell" /></tr>
        </thead>
        <tbody>
          {rows.map((m) => {
            const action = m.voided ? <Badge tone="muted">{t("បានលុប")}</Badge> : <Link className="link" href={`/cash/${m.id}`}>{t("កែ")}</Link>;
            return (
              <tr key={m.id} className={m.voided ? "text-soft" : ""}>
                <td className="whitespace-nowrap">{day(m.date)}<span className="block"><Badge tone={m.voided ? "muted" : CASH_KIND[m.kind].tone}>{t(CASH_KIND[m.kind].label)}</Badge></span></td>
                <td>
                  {m.invoice_id ? <>{t("លក់ទំនិញ")} <Link className="link" href={`/invoices/${m.invoice_id}`}>{m.invoice}</Link></> : m.category}
                  {!m.invoice_id && m.ref_no && <span className="block text-sm text-soft">{m.ref_no}</span>}
                  {m.note && <span className="block text-sm text-soft">{m.note}</span>}
                </td>
                <td className="hidden md:table-cell">{m.party}</td>
                <td className="hidden lg:table-cell">{t(METHOD[m.method])}</td>
                <td className="hidden lg:table-cell">{m.user_name}</td>
                <td className={`n font-medium ${m.voided ? "line-through" : m.kind === "income" ? "text-ok" : "text-bad"}`}>
                  {usd(m.kind === "income" ? m.amount : -m.amount)}
                  <span className="block font-normal sm:hidden">{action}</span>
                </td>
                <td className="hidden text-right sm:table-cell">{action}</td>
              </tr>
            );
          })}
        </tbody>
      </Table>
      <Pager path="/cash" params={params} page={page} total={total} />
    </>
  );
}
