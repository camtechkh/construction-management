import { Undo2 } from "lucide-react";
import { FilterBar } from "@/components/filter-bar";
import { LoanTable } from "@/components/loan-table";
import { ExportBar, PageHeader, PAGE_SIZE, Pager } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { num } from "@/lib/format";
import { getT, pageTitle } from "@/lib/i18n";
import { categories, listLoans, names, projectOptions } from "@/lib/lists";
import { readSearch, type Search } from "@/lib/params";

export const generateMetadata = pageTitle("ប្រគល់វិញ និងប្រវត្តិ");

export default async function Loans({ searchParams }: { searchParams: Search }) {
  const [t] = await Promise.all([getT(), requireUser()]);
  const { params, page } = await readSearch(searchParams, ["q", "show", "category", "project", "from", "to"]);
  const [rows, projects, types, suggest] = await Promise.all([
    listLoans(params, PAGE_SIZE, (page - 1) * PAGE_SIZE),
    projectOptions(),
    categories("tools"),
    names("tools"),
  ]);
  const total = rows[0]?.total ?? 0;
  const what = params.show === "all" ? "ប្រវត្តិទាំងអស់" : params.show === "late" ? "ហួសថ្ងៃប្រគល់" : "កំពុងប្រើក្រៅឃ្លាំង";
  return (
    <>
      <PageHeader icon={Undo2} title={t("ប្រគល់វិញ និងប្រវត្តិ")} sub={`${t(what)}: ${num(total)}`}>
        <ExportBar kind="loans" params={params} />
      </PageHeader>
      <FilterBar
        path="/loans"
        params={params}
        filters={[
          { type: "text", name: "q", label: t("លេខកូដ, ឈ្មោះ, អ្នកយកប្រើ"), suggest },
          { type: "select", name: "show", label: t("បង្ហាញ"), empty: t("កំពុងប្រើក្រៅឃ្លាំង"), options: [["late", t("ហួសថ្ងៃប្រគល់")], ["all", t("ប្រវត្តិទាំងអស់")]] },
          { type: "select", name: "category", label: t("ប្រភេទ"), options: types },
          { type: "select", name: "project", label: t("ការដ្ឋាន"), options: projects },
          { type: "date", name: "from", label: t("បើកចេញពីថ្ងៃ") },
          { type: "date", name: "to", label: t("ដល់ថ្ងៃ") },
        ]}
      />
      <LoanTable rows={rows} empty={t("គ្មានគ្រឿងម៉ូទ័រត្រូវនឹងការស្វែងរកនេះទេ។")} />
      <Pager path="/loans" params={params} page={page} total={total} />
    </>
  );
}
