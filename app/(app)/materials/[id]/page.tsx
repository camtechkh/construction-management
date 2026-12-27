import type { Metadata } from "next";
import Link from "@/components/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { Fold } from "@/components/change-form";
import { MovementTable } from "@/components/movement-table";
import { Badge, Details, PageHeader } from "@/components/ui";
import { countStock } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { num } from "@/lib/format";
import { listMovements } from "@/lib/lists";
import { readId, type IdParams } from "@/lib/params";

export const metadata: Metadata = { title: "សម្ភារៈ" };

export default async function Material({ params }: IdParams) {
  const user = await requireUser();
  const id = await readId(params);
  const [[m], movements] = await Promise.all([
    query("SELECT * FROM materials WHERE id = $1", [id]),
    listMovements({ material: id }, 50, 0),
  ]);
  if (!m) notFound();
  return (
    <>
      <PageHeader title={m.name} sub={m.code}>
        {!m.archived && (
          <>
            <Link className="btn btn-main" href={`/stock/in?m=${id}`}>ទទួលចូល</Link>
            <Link className="btn btn-main" href={`/stock/out?m=${id}`}>បើកចេញ</Link>
            <Link className="btn" href={`/materials/${id}/edit`}>កែ</Link>
          </>
        )}
      </PageHeader>
      <div className="space-y-6">
        <div className="card">
          <p className="mb-4 flex flex-wrap items-center gap-x-3">
            <span className="text-3xl leading-10 font-semibold tabular-nums">{num(m.qty)} {m.unit}</span>
            {m.archived ? <Badge tone="muted">បានលុប</Badge> : m.qty <= m.min_qty && <Badge tone="bad">{m.qty === 0 ? "អស់" : "ជិតអស់"}</Badge>}
          </p>
          <Details items={[["ប្រភេទ", m.category], ["ទីតាំងក្នុងឃ្លាំង", m.location], ["ចំនួនអប្បបរមា", `${num(m.min_qty)} ${m.unit}`], ["កំណត់ចំណាំ", m.note]]} />
        </div>
        {user.role === "admin" && !m.archived && (
          <Fold title="រាប់ស្តុកជាក់ស្ដែង">
            <p>បញ្ចូលចំនួនដែលរាប់បានពិតប្រាកដ។ ប្រព័ន្ធនឹងកត់ត្រាភាពខុសគ្នាដោយស្វ័យប្រវត្តិ។</p>
            <ActionForm action={countStock.bind(null, id)} submit="រក្សាទុកការរាប់">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="counted">ចំនួនដែលរាប់បាន ({m.unit})</label>
                  <input id="counted" name="counted" type="number" inputMode="decimal" step="any" min={0} required className="input" />
                </div>
                <div>
                  <label className="label" htmlFor="count-note">កំណត់ចំណាំ</label>
                  <input id="count-note" name="note" className="input" />
                </div>
              </div>
            </ActionForm>
          </Fold>
        )}
        <section>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2>ប្រវត្តិចេញចូល</h2>
            {movements.length === 50 && <Link className="link" href={`/movements?q=${encodeURIComponent(m.code)}`}>មើលទាំងអស់</Link>}
          </div>
          <MovementTable rows={movements} user={user} hideMaterial />
        </section>
      </div>
    </>
  );
}
