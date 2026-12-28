import { Drill, Plus } from "lucide-react";
import { FilterBar } from "@/components/filter-bar";
import Link from "@/components/link";
import { Thumb } from "@/components/photo";
import { Badge, ExportBar, PageHeader, PAGE_SIZE, Pager, Table } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { day, num, TOOL_STATUS } from "@/lib/format";
import { getT, pageTitle } from "@/lib/i18n";
import { categories, listTools, names } from "@/lib/lists";
import { readSearch, type Search } from "@/lib/params";

export const generateMetadata = pageTitle("បញ្ជីគ្រឿងម៉ូទ័រ");

export default async function Tools({ searchParams }: { searchParams: Search }) {
  const [t] = await Promise.all([getT(), requireUser()]);
  const { params, page } = await readSearch(searchParams, ["q", "category", "status", "from", "to"]);
  const [rows, types, suggest] = await Promise.all([
    listTools(params, PAGE_SIZE, (page - 1) * PAGE_SIZE),
    categories("tools"),
    names("tools"),
  ]);
  const total = rows[0]?.total ?? 0;
  return (
    <>
      <PageHeader icon={Drill} title={t("បញ្ជីគ្រឿងម៉ូទ័រ")} sub={t("{0} គ្រឿង", num(total))}>
        <ExportBar kind="tools" params={params} />
        <Link className="btn btn-main" href="/tools/new"><Plus aria-hidden /> {t("បន្ថែមគ្រឿងម៉ូទ័រ")}</Link>
      </PageHeader>
      <FilterBar
        path="/tools"
        params={params}
        filters={[
          { type: "text", name: "q", label: t("ឈ្មោះ, កូដ, លេខស៊េរី"), suggest },
          { type: "select", name: "category", label: t("ប្រភេទ"), options: types },
          { type: "select", name: "status", label: t("ស្ថានភាព"), options: Object.entries(TOOL_STATUS).map(([k, s]) => [k, t(s.label)]) },
          { type: "date", name: "from", label: t("បញ្ចូលពីថ្ងៃ") },
          { type: "date", name: "to", label: t("ដល់ថ្ងៃ") },
        ]}
      />
      <Table empty={!rows.length && t("រកមិនឃើញគ្រឿងម៉ូទ័រទេ។ ចុច «បន្ថែមគ្រឿងម៉ូទ័រ» ដើម្បីបញ្ចូលថ្មី។")}>
        <thead>
          <tr>
            <th>{t("គ្រឿងម៉ូទ័រ")}</th>
            <th className="hidden md:table-cell">{t("ប្រភេទ")}</th>
            <th className="hidden md:table-cell">{t("ម៉ាក / ម៉ូដែល")}</th>
            <th className="hidden lg:table-cell">{t("លេខស៊េរី")}</th>
            <th>{t("ស្ថានភាព")}</th>
            <th className="hidden xl:table-cell">{t("ថ្ងៃបញ្ចូល")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((x) => (
            <tr key={x.id}>
              <td>
                <div className="flex gap-3">
                  <Thumb id={x.photo_id} kind="tool" />
                  <div className="min-w-0"><Link className="link whitespace-nowrap" href={`/tools/${x.id}`}>{x.code}</Link><span className="block">{x.name}</span></div>
                </div>
              </td>
              <td className="hidden md:table-cell">{x.category}</td>
              <td className="hidden md:table-cell">{x.brand}<span className="block text-sm text-soft">{x.model}</span></td>
              <td className="hidden lg:table-cell">{x.serial_no}</td>
              <td>
                <Badge tone={TOOL_STATUS[x.status].tone}>{t(TOOL_STATUS[x.status].label)}</Badge>
                {x.loan_id && <Link className="link block text-sm" href={`/loans/${x.loan_id}`}>{x.borrower}{x.project && `, ${x.project}`}</Link>}
              </td>
              <td className="hidden whitespace-nowrap xl:table-cell">{day(x.added)}</td>
            </tr>
          ))}
        </tbody>
      </Table>
      <Pager path="/tools" params={params} page={page} total={total} />
    </>
  );
}
