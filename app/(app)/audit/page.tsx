import { Activity } from "lucide-react";
import { ActivityTable } from "@/components/activity-table";
import { FilterBar } from "@/components/filter-bar";
import { ExportBar, PageHeader, PAGE_SIZE, Pager } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import { ENTITY_NAMES } from "@/lib/fields";
import { num } from "@/lib/format";
import { getT, pageTitle } from "@/lib/i18n";
import { listActivity } from "@/lib/lists";
import { readSearch, type Search } from "@/lib/params";

export const generateMetadata = pageTitle("តាមដានសកម្មភាព");

export default async function Audit({ searchParams }: { searchParams: Search }) {
  const [t] = await Promise.all([getT(), requireAdmin()]);
  const { params, page } = await readSearch(searchParams, ["q", "user", "type", "from", "to"]);
  const [rows, users] = await Promise.all([
    listActivity(params, PAGE_SIZE, (page - 1) * PAGE_SIZE),
    query("SELECT id, name FROM users ORDER BY role DESC, name"),
  ]);
  const total = rows[0]?.total ?? 0;
  return (
    <>
      <PageHeader icon={Activity} title={t("តាមដានសកម្មភាព")} sub={t("អ្វីៗដែល Staff និង Admin បានធ្វើក្នុងប្រព័ន្ធ៖ {0} កំណត់ត្រា", num(total))}>
        <ExportBar kind="audit" params={params} />
      </PageHeader>
      <FilterBar
        path="/audit"
        params={params}
        filters={[
          { type: "text", name: "q", label: t("ឈ្មោះ ឬលេខកូដ") },
          { type: "select", name: "user", label: t("អ្នកប្រើ"), options: users.map((u) => [String(u.id), u.name]) },
          { type: "select", name: "type", label: t("ប្រភេទ"), options: Object.entries(ENTITY_NAMES).map(([k, v]) => [k, t(v)]) },
          { type: "date", name: "from", label: t("ពីថ្ងៃ") },
          { type: "date", name: "to", label: t("ដល់ថ្ងៃ") },
        ]}
      />
      <ActivityTable rows={rows} />
      <Pager path="/audit" params={params} page={page} total={total} />
    </>
  );
}
