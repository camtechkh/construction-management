import { History } from "lucide-react";
import { FilterBar } from "@/components/filter-bar";
import { MovementTable } from "@/components/movement-table";
import { ExportBar, PageHeader, PAGE_SIZE, Pager } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { MOVEMENT_TYPE, num } from "@/lib/format";
import { getT, pageTitle } from "@/lib/i18n";
import { categories, listMovements, names, projectOptions } from "@/lib/lists";
import { readSearch, type Search } from "@/lib/params";

export const generateMetadata = pageTitle("ប្រវត្តិចេញចូល");

export default async function Movements({ searchParams }: { searchParams: Search }) {
  const [t, user] = await Promise.all([getT(), requireUser()]);
  const { params, page } = await readSearch(searchParams, ["q", "type", "category", "project", "from", "to"]);
  const [rows, projects, types, suggest] = await Promise.all([
    listMovements(params, PAGE_SIZE, (page - 1) * PAGE_SIZE),
    projectOptions(),
    categories("materials"),
    names("materials"),
  ]);
  const total = rows[0]?.total ?? 0;
  return (
    <>
      <PageHeader icon={History} title={t("ប្រវត្តិចេញចូល")} sub={t("{0} កំណត់ត្រា", num(total))}>
        <ExportBar kind="movements" params={params} />
      </PageHeader>
      <FilterBar
        path="/movements"
        params={params}
        filters={[
          { type: "text", name: "q", label: t("សម្ភារៈ, អ្នកទទួល, លេខប័ណ្ណ"), suggest },
          { type: "select", name: "type", label: t("ចេញ / ចូល"), options: Object.entries(MOVEMENT_TYPE).map(([k, s]) => [k, t(s.label)]) },
          { type: "select", name: "category", label: t("ប្រភេទ"), options: types },
          { type: "select", name: "project", label: t("ការដ្ឋាន"), options: projects },
          { type: "date", name: "from", label: t("ពីថ្ងៃ") },
          { type: "date", name: "to", label: t("ដល់ថ្ងៃ") },
        ]}
      />
      <MovementTable rows={rows} user={user} />
      <Pager path="/movements" params={params} page={page} total={total} />
    </>
  );
}
