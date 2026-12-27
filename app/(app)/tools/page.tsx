import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Filters, PageHeader, PAGE_SIZE, Pager, Table } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { num, TOOL_STATUS } from "@/lib/format";
import { like, readSearch, type Search } from "@/lib/params";

export const metadata: Metadata = { title: "បញ្ជីគ្រឿងម៉ូទ័រ" };

export default async function Tools({ searchParams }: { searchParams: Search }) {
  await requireUser();
  const { params, page } = await readSearch(searchParams, ["q", "status"]);
  const rows = await query(
    `SELECT t.*, l.id AS loan_id, l.borrower, p.name AS project, count(*) OVER () AS total
     FROM tools t LEFT JOIN loans l ON l.tool_id = t.id AND l.returned_date IS NULL AND NOT l.voided
     LEFT JOIN projects p ON p.id = l.project_id
     WHERE NOT t.archived AND ($1::text IS NULL OR concat_ws(' ', t.code, t.name, t.brand, t.model, t.serial_no, t.category) ILIKE $1)
       AND ($2::text IS NULL OR t.status = $2)
     ORDER BY t.code LIMIT ${PAGE_SIZE} OFFSET $3`,
    [like(params.q), params.status ?? null, (page - 1) * PAGE_SIZE],
  );
  const total = rows[0]?.total ?? 0;
  return (
    <>
      <PageHeader title="បញ្ជីគ្រឿងម៉ូទ័រ" sub={`${num(total)} គ្រឿង`}>
        <a className="btn" href="/export/tools">ទាញយក Excel (CSV)</a>
        <Link className="btn btn-main" href="/tools/new">បន្ថែមគ្រឿងម៉ូទ័រ</Link>
      </PageHeader>
      <Filters>
        <input className="input sm:w-64" name="q" defaultValue={params.q} placeholder="លេខកូដ, ឈ្មោះ, លេខស៊េរី" aria-label="ស្វែងរក" />
        <select className="input w-auto" name="status" defaultValue={params.status ?? ""} aria-label="ស្ថានភាព">
          <option value="">គ្រប់ស្ថានភាព</option>
          {Object.entries(TOOL_STATUS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
        </select>
      </Filters>
      <Table empty={!rows.length && "រកមិនឃើញគ្រឿងម៉ូទ័រទេ។ ចុច «បន្ថែមគ្រឿងម៉ូទ័រ» ដើម្បីបញ្ចូលថ្មី។"}>
        <thead>
          <tr><th>លេខកូដ</th><th>ឈ្មោះ</th><th className="hidden md:table-cell">ម៉ាក / ម៉ូដែល</th><th>ស្ថានភាព</th></tr>
        </thead>
        <tbody>
          {rows.map((t) => (
            <tr key={t.id}>
              <td className="whitespace-nowrap"><Link className="link" href={`/tools/${t.id}`}>{t.code}</Link></td>
              <td>{t.name}<span className="block text-sm text-soft">{t.category}</span></td>
              <td className="hidden md:table-cell">{[t.brand, t.model].filter(Boolean).join(" ")}</td>
              <td>
                <Badge tone={TOOL_STATUS[t.status].tone}>{TOOL_STATUS[t.status].label}</Badge>
                {t.loan_id && <Link className="link block text-sm" href={`/loans/${t.loan_id}`}>{t.borrower}{t.project && `, ${t.project}`}</Link>}
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
      <Pager path="/tools" params={params} page={page} total={total} />
    </>
  );
}
