import { getT, pageTitle } from "@/lib/i18n";
import { HardHat } from "lucide-react";
import Link from "@/components/link";
import { ActionForm } from "@/components/action-form";
import { FilterBar } from "@/components/filter-bar";
import { Fields } from "@/components/fields";
import { ExportBar, PageHeader, PAGE_SIZE, Pager, Table } from "@/components/ui";
import { createRecord } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { fieldsForNew } from "@/lib/fields";
import { num } from "@/lib/format";
import { listProjects } from "@/lib/lists";
import { readSearch, type Search } from "@/lib/params";

export const generateMetadata = pageTitle("ការដ្ឋាន");

export default async function Projects({ searchParams }: { searchParams: Search }) {
  const [t] = await Promise.all([getT(), requireUser()]);
  const { params, page } = await readSearch(searchParams, ["q", "from", "to"]);
  const rows = await listProjects(params, PAGE_SIZE, (page - 1) * PAGE_SIZE);
  return (
    <>
      <PageHeader icon={HardHat} title={t("ការដ្ឋាន")} sub={t("ប្រើសម្រាប់កត់ត្រាថា សម្ភារៈ និងគ្រឿងម៉ូទ័រទៅការដ្ឋានណា។")}>
        <ExportBar kind="projects" params={params} />
      </PageHeader>
      <FilterBar
        path="/projects"
        params={params}
        filters={[
          { type: "text", name: "q", label: t("ឈ្មោះ ឬទីតាំង") },
          { type: "date", name: "from", label: t("បញ្ចូលពីថ្ងៃ") },
          { type: "date", name: "to", label: t("ដល់ថ្ងៃ") },
        ]}
      />
      <div className="space-y-6">
        <Table empty={!rows.length && t("មិនទាន់មានការដ្ឋានទេ។")}>
          <thead><tr><th>{t("ការដ្ឋាន")}</th><th className="n">{t("សម្ភារៈបើកចេញ")}</th><th className="n">{t("គ្រឿងម៉ូទ័រកំពុងប្រើ")}</th><th /></tr></thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <td>{p.name}<span className="block text-sm text-soft">{p.location}</span></td>
                <td className="n"><Link className="link" href={`/movements?project=${p.id}`}>{num(p.slips)}</Link></td>
                <td className="n">{num(p.tools)}</td>
                <td className="text-right"><Link className="link" href={`/projects/${p.id}`}>{t("កែ")}</Link></td>
              </tr>
            ))}
          </tbody>
        </Table>
        <Pager path="/projects" params={params} page={page} total={rows[0]?.total ?? 0} />
        <section className="card">
          <h2 className="mb-3">{t("បន្ថែមការដ្ឋាន")}</h2>
          {/* a new key per saved project empties the form */}
          <ActionForm key={rows.length} action={createRecord.bind(null, "project")} submit={t("រក្សាទុក")}>
            <Fields fields={fieldsForNew("project")} />
          </ActionForm>
        </section>
      </div>
    </>
  );
}
