import { Package, Plus } from "lucide-react";
import { FilterBar } from "@/components/filter-bar";
import Link from "@/components/link";
import { Thumb } from "@/components/photo";
import { Badge, ExportBar, PageHeader, PAGE_SIZE, Pager, Table } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { day, num } from "@/lib/format";
import { getT, pageTitle } from "@/lib/i18n";
import { categories, listMaterials, names } from "@/lib/lists";
import { readSearch, type Search } from "@/lib/params";

export const generateMetadata = pageTitle("បញ្ជីសម្ភារៈ");

export default async function Materials({ searchParams }: { searchParams: Search }) {
  const [t] = await Promise.all([getT(), requireUser()]);
  const { params, page } = await readSearch(searchParams, ["q", "category", "low", "from", "to"]);
  const [rows, types, suggest] = await Promise.all([
    listMaterials(params, PAGE_SIZE, (page - 1) * PAGE_SIZE),
    categories("materials"),
    names("materials"),
  ]);
  const total = rows[0]?.total ?? 0;
  const price = (n: number | null) => (n == null ? "–" : `$${num(n, 4)}`);
  return (
    <>
      <PageHeader icon={Package} title={t("បញ្ជីសម្ភារៈ")} sub={t("{0} មុខ", num(total))}>
        <ExportBar kind="materials" params={params} />
        <Link className="btn btn-main" href="/materials/new"><Plus aria-hidden /> {t("បន្ថែមសម្ភារៈ")}</Link>
      </PageHeader>
      <FilterBar
        path="/materials"
        params={params}
        filters={[
          { type: "text", name: "q", label: t("ឈ្មោះ, កូដ, ម៉ាក, បាកូដ"), suggest },
          { type: "select", name: "category", label: t("ប្រភេទ"), options: types },
          { type: "date", name: "from", label: t("បញ្ចូលពីថ្ងៃ") },
          { type: "date", name: "to", label: t("ដល់ថ្ងៃ") },
          { type: "check", name: "low", label: t("ជិតអស់") },
        ]}
      />
      <Table empty={!rows.length && t("រកមិនឃើញសម្ភារៈទេ។ ចុច «បន្ថែមសម្ភារៈ» ដើម្បីបញ្ចូលថ្មី។")}>
        <thead>
          <tr>
            <th>{t("សម្ភារៈ")}</th>
            <th className="hidden md:table-cell">{t("ប្រភេទ")}</th>
            <th className="hidden lg:table-cell">{t("ម៉ាក / ទំហំ")}</th>
            <th className="n hidden xl:table-cell">{t("តម្លៃទិញ")}</th>
            <th className="n hidden sm:table-cell">{t("តម្លៃលក់")}</th>
            <th className="n">{t("ក្នុងស្តុក")}</th>
            <th className="hidden xl:table-cell">{t("ថ្ងៃបញ្ចូល")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((m) => (
            <tr key={m.id}>
              <td>
                <div className="flex gap-3">
                  <Thumb id={m.photo_id} kind="material" />
                  <div className="min-w-0"><Link className="link" href={`/materials/${m.id}`}>{m.name}</Link><span className="block text-sm text-soft">{m.code}</span></div>
                </div>
              </td>
              <td className="hidden md:table-cell">{m.category}</td>
              <td className="hidden lg:table-cell">{m.brand}<span className="block text-sm text-soft">{m.spec}</span></td>
              <td className="n hidden xl:table-cell">{price(m.cost_price)}</td>
              <td className="n hidden font-medium sm:table-cell">{price(m.sale_price)}</td>
              <td className="n">
                <span className="font-medium">{num(m.qty)}</span> {m.unit}
                {m.qty <= m.min_qty && <span className="block"><Badge tone="bad">{m.qty === 0 ? t("អស់") : t("ជិតអស់")}</Badge></span>}
              </td>
              <td className="hidden whitespace-nowrap xl:table-cell">{day(m.added)}</td>
            </tr>
          ))}
        </tbody>
      </Table>
      <Pager path="/materials" params={params} page={page} total={total} />
    </>
  );
}
