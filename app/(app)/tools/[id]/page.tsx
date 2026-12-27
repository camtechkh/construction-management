import type { Metadata } from "next";
import Link from "@/components/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { Fold } from "@/components/change-form";
import { LoanTable } from "@/components/loan-table";
import { Badge, Details, PageHeader } from "@/components/ui";
import { setToolStatus } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { time, TOOL_STATUS } from "@/lib/format";
import { listLoans } from "@/lib/lists";
import { readId, type IdParams } from "@/lib/params";

export const metadata: Metadata = { title: "គ្រឿងម៉ូទ័រ" };

export default async function Tool({ params }: IdParams) {
  const user = await requireUser();
  const id = await readId(params);
  const [[t], loans, events] = await Promise.all([
    query("SELECT * FROM tools WHERE id = $1", [id]),
    listLoans({ tool: id, show: "all" }, 50, 0),
    query(
      `SELECT a.id, a.action, a.detail, a.at, u.name FROM audit_log a JOIN users u ON u.id = a.user_id
       WHERE a.entity = 'tool' AND a.entity_id = $1 AND a.detail ? 'note' ORDER BY a.at DESC LIMIT 20`,
      [id],
    ),
  ]);
  if (!t) notFound();
  const open = loans.find((l) => !l.returned_date && !l.voided);
  const choices = [
    ["available", t.status === "repair" ? "ជួសជុលរួច ត្រឡប់ចូលឃ្លាំង" : "ត្រឡប់ចូលឃ្លាំង"],
    ["repair", "ដាក់ជួសជុល"],
    ["lost", "បាត់ / ឈប់ប្រើ"],
  ].filter(([s]) => s !== t.status && (user.role === "admin" || (s !== "lost" && t.status !== "lost")));
  return (
    <>
      <PageHeader title={t.name} sub={<>លេខកូដ <strong className="text-ink">{t.code}</strong></>}>
        {!t.archived && (
          <>
            {t.status === "available" && <Link className="btn btn-main" href={`/checkout?t=${id}`}>បើកចេញប្រើ</Link>}
            {open && <Link className="btn btn-main" href={`/loans/${open.id}`}>ប្រគល់វិញ</Link>}
            <Link className="btn" href={`/tools/${id}/edit`}>កែ</Link>
          </>
        )}
      </PageHeader>
      <div className="space-y-6">
        <div className="card">
          <p className="mb-4">
            {t.archived ? <Badge tone="muted">បានលុប</Badge> : <Badge tone={TOOL_STATUS[t.status].tone}>{TOOL_STATUS[t.status].label}</Badge>}
          </p>
          <Details items={[["ប្រភេទ", t.category], ["ម៉ាក / ម៉ូដែល", [t.brand, t.model].filter(Boolean).join(" ") || null], ["លេខស៊េរី", t.serial_no], ["ទីតាំងក្នុងឃ្លាំង", t.location], ["កំណត់ចំណាំ", t.note]]} />
        </div>
        {!t.archived && t.status !== "out" && choices.length > 0 && (
          <Fold title="ប្ដូរស្ថានភាព (ជួសជុល / បាត់)">
            <ActionForm action={setToolStatus.bind(null, id)} submit="រក្សាទុក">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="status">ស្ថានភាពថ្មី</label>
                  <select id="status" name="status" className="input">
                    {choices.map(([s, label]) => <option key={s} value={s}>{label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="status-note">កំណត់ចំណាំ</label>
                  <input id="status-note" name="note" className="input" placeholder="ឧ. កន្លែងជួសជុល, តម្លៃ" />
                </div>
              </div>
            </ActionForm>
          </Fold>
        )}
        <section>
          <h2 className="mb-2">ប្រវត្តិយកប្រើ</h2>
          <LoanTable rows={loans} hideTool empty="មិនទាន់មានអ្នកយកប្រើទេ។" />
        </section>
        {events.length > 0 && (
          <section>
            <h2 className="mb-2">ប្រវត្តិជួសជុល និងស្ថានភាព</h2>
            <ul className="card divide-y divide-line py-1!">
              {events.map((e) => (
                <li key={e.id} className="py-2">
                  {e.action}{e.detail.note && `៖ ${e.detail.note}`}
                  <span className="block text-sm text-soft">{time(e.at)}, {e.name}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
