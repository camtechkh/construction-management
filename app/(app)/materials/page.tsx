import type { Metadata } from "next";
import Link from "@/components/link";
import { Badge, ExportLink, Filters, PageHeader, PAGE_SIZE, Pager, Table } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { num } from "@/lib/format";
import { listMaterials } from "@/lib/lists";
import { readSearch, type Search } from "@/lib/params";

export const metadata: Metadata = { title: "បញ្ជីសម្ភារៈ" };

export default async function Materials({ searchParams }: { searchParams: Search }) {
  await requireUser();
  const { params, page } = await readSearch(searchParams, ["q", "category", "low"]);
  const [rows, categories] = await Promise.all([
    listMaterials(params, PAGE_SIZE, (page - 1) * PAGE_SIZE),
    query("SELECT DISTINCT category AS v FROM materials WHERE category IS NOT NULL AND NOT archived ORDER BY 1"),
  ]);
  const total = rows[0]?.total ?? 0;
  return (
    <>
      <PageHeader title="បញ្ជីសម្ភារៈ" sub={`${num(total)} មុខ`}>
        <ExportLink kind="materials" params={params} />
        <Link className="btn btn-main" href="/materials/new">បន្ថែមសម្ភារៈ</Link>
      </PageHeader>
      <Filters>
        <input className="input sm:w-64" name="q" defaultValue={params.q} placeholder="ឈ្មោះ ឬលេខកូដ" aria-label="ស្វែងរក" />
        <select className="input w-auto" name="category" defaultValue={params.category ?? ""} aria-label="ប្រភេទ">
          <option value="">គ្រប់ប្រភេទ</option>
          {categories.map((c) => <option key={c.v}>{c.v}</option>)}
        </select>
        <label className="flex min-h-11 items-center gap-2 px-1">
          <input type="checkbox" name="low" value="1" defaultChecked={!!params.low} className="size-5 accent-accent" /> ជិតអស់
        </label>
      </Filters>
      <Table empty={!rows.length && "រកមិនឃើញសម្ភារៈទេ។ ចុច «បន្ថែមសម្ភារៈ» ដើម្បីបញ្ចូលថ្មី។"}>
        <thead>
          <tr>
            <th>សម្ភារៈ</th><th className="hidden md:table-cell">ប្រភេទ</th><th className="hidden md:table-cell">ទីតាំង</th>
            <th className="n">ក្នុងស្តុក</th><th className="n hidden sm:table-cell">អប្បបរមា</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((m) => (
            <tr key={m.id}>
              <td><Link className="link" href={`/materials/${m.id}`}>{m.name}</Link><span className="block text-sm text-soft">{m.code}</span></td>
              <td className="hidden md:table-cell">{m.category}</td>
              <td className="hidden md:table-cell">{m.location}</td>
              <td className="n"><span className="font-medium">{num(m.qty)}</span> {m.unit}{m.qty <= m.min_qty && <span className="block"><Badge tone="bad">{m.qty === 0 ? "អស់" : "ជិតអស់"}</Badge></span>}</td>
              <td className="n hidden sm:table-cell">{num(m.min_qty)}</td>
            </tr>
          ))}
        </tbody>
      </Table>
      <Pager path="/materials" params={params} page={page} total={total} />
    </>
  );
}
