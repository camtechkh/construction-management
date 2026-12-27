import type { Metadata } from "next";
import { LoanTable } from "@/components/loan-table";
import { Filters, PageHeader, PAGE_SIZE, Pager } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { num } from "@/lib/format";
import { listLoans } from "@/lib/lists";
import { readSearch, type Search } from "@/lib/params";

export const metadata: Metadata = { title: "ប្រគល់វិញ និងប្រវត្តិ" };

export default async function Loans({ searchParams }: { searchParams: Search }) {
  await requireUser();
  const { params, page } = await readSearch(searchParams, ["q", "show"]);
  const rows = await listLoans(params, PAGE_SIZE, (page - 1) * PAGE_SIZE);
  const total = rows[0]?.total ?? 0;
  return (
    <>
      <PageHeader title="ប្រគល់វិញ និងប្រវត្តិ" sub={`${num(total)} កំណត់ត្រា`}>
        <a className="btn" href="/export/loans">ទាញយក Excel (CSV)</a>
      </PageHeader>
      <Filters>
        <input className="input sm:w-64" name="q" defaultValue={params.q} placeholder="លេខកូដ, ឈ្មោះ, អ្នកយកប្រើ" aria-label="ស្វែងរក" />
        <select className="input w-auto" name="show" defaultValue={params.show ?? "open"} aria-label="បង្ហាញ">
          <option value="open">កំពុងប្រើក្រៅឃ្លាំង</option>
          <option value="late">ហួសថ្ងៃប្រគល់</option>
          <option value="all">ប្រវត្តិទាំងអស់</option>
        </select>
      </Filters>
      <LoanTable rows={rows} empty="គ្មានគ្រឿងម៉ូទ័រត្រូវនឹងការស្វែងរកនេះទេ។" />
      <Pager path="/loans" params={params} page={page} total={total} />
    </>
  );
}
