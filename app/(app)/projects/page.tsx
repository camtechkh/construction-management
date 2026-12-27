import type { Metadata } from "next";
import Link from "@/components/link";
import { ActionForm } from "@/components/action-form";
import { Fields } from "@/components/fields";
import { ExportLink, PageHeader, Table } from "@/components/ui";
import { createRecord } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { fieldsForNew } from "@/lib/fields";
import { num } from "@/lib/format";

export const metadata: Metadata = { title: "ការដ្ឋាន" };

export default async function Projects() {
  await requireUser();
  const rows = await query(
    `SELECT p.*, (SELECT count(*) FROM movements v WHERE v.project_id = p.id AND NOT v.voided) AS slips,
            (SELECT count(*) FROM loans l WHERE l.project_id = p.id AND l.returned_date IS NULL AND NOT l.voided) AS tools
     FROM projects p WHERE NOT p.archived ORDER BY p.name`,
  );
  return (
    <>
      <PageHeader title="ការដ្ឋាន" sub="ប្រើសម្រាប់កត់ត្រាថា សម្ភារៈ និងគ្រឿងម៉ូទ័រទៅការដ្ឋានណា។">
        <ExportLink kind="projects" />
      </PageHeader>
      <div className="space-y-6">
        <Table empty={!rows.length && "មិនទាន់មានការដ្ឋានទេ។"}>
          <thead><tr><th>ការដ្ឋាន</th><th className="n">សម្ភារៈបើកចេញ</th><th className="n">គ្រឿងម៉ូទ័រកំពុងប្រើ</th><th /></tr></thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <td>{p.name}<span className="block text-sm text-soft">{p.location}</span></td>
                <td className="n"><Link className="link" href={`/movements?project=${p.id}`}>{num(p.slips)}</Link></td>
                <td className="n">{num(p.tools)}</td>
                <td className="text-right"><Link className="link" href={`/projects/${p.id}`}>កែ</Link></td>
              </tr>
            ))}
          </tbody>
        </Table>
        <section className="card">
          <h2 className="mb-3">បន្ថែមការដ្ឋាន</h2>
          {/* a new key per saved project empties the form */}
          <ActionForm key={rows.length} action={createRecord.bind(null, "project")} submit="រក្សាទុក">
            <Fields fields={fieldsForNew("project")} />
          </ActionForm>
        </section>
      </div>
    </>
  );
}
