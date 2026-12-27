import type { Metadata } from "next";
import { MovementTable } from "@/components/movement-table";
import { Filters, PageHeader, PAGE_SIZE, Pager } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { num } from "@/lib/format";
import { listMovements } from "@/lib/lists";
import { readSearch, type Search } from "@/lib/params";

export const metadata: Metadata = { title: "ប្រវត្តិចេញចូល" };

export default async function Movements({ searchParams }: { searchParams: Search }) {
  const user = await requireUser();
  const { params, page } = await readSearch(searchParams, ["q", "type", "project", "from", "to"]);
  const [rows, projects] = await Promise.all([
    listMovements(params, PAGE_SIZE, (page - 1) * PAGE_SIZE),
    query("SELECT id, name FROM projects ORDER BY name"),
  ]);
  const total = rows[0]?.total ?? 0;
  return (
    <>
      <PageHeader title="ប្រវត្តិចេញចូល" sub={`${num(total)} កំណត់ត្រា`}>
        <a className="btn" href={`/export/movements?${new URLSearchParams(params)}`}>ទាញយក Excel (CSV)</a>
      </PageHeader>
      <Filters>
        <input className="input sm:w-56" name="q" defaultValue={params.q} placeholder="សម្ភារៈ, អ្នកទទួល, លេខប័ណ្ណ" aria-label="ស្វែងរក" />
        <select className="input w-auto" name="type" defaultValue={params.type ?? ""} aria-label="ប្រភេទ">
          <option value="">ចេញ និងចូល</option>
          <option value="in">ទទួលចូល</option>
          <option value="out">បើកចេញ</option>
          <option value="adjust">កែតាមការរាប់</option>
        </select>
        <select className="input w-auto max-w-full" name="project" defaultValue={params.project ?? ""} aria-label="ការដ្ឋាន">
          <option value="">គ្រប់ការដ្ឋាន</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <label className="text-sm text-soft">ពីថ្ងៃ<input className="input w-auto text-ink" type="date" name="from" defaultValue={params.from} /></label>
        <label className="text-sm text-soft">ដល់ថ្ងៃ<input className="input w-auto text-ink" type="date" name="to" defaultValue={params.to} /></label>
      </Filters>
      <MovementTable rows={rows} user={user} />
      <Pager path="/movements" params={params} page={page} total={total} />
    </>
  );
}
