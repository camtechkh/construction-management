import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { ChangeList } from "@/components/change-list";
import { Badge, PageHeader, PAGE_SIZE, Pager } from "@/components/ui";
import { cancelRequest, reviewRequest } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { ENTITY_LABEL, type Entity } from "@/lib/fields";
import { REQUEST_ACTION, REQUEST_STATUS, time } from "@/lib/format";
import { readSearch, type Search } from "@/lib/params";

export const metadata: Metadata = { title: "សំណើសុំកែ" };

export default async function Requests({ searchParams }: { searchParams: Search }) {
  const user = await requireUser();
  const admin = user.role === "admin";
  const { page } = await readSearch(searchParams, []);
  const [rows, projects] = await Promise.all([
    query(
      `SELECT r.*, u.name AS requester, v.name AS reviewer, count(*) OVER () AS total FROM change_requests r
       JOIN users u ON u.id = r.requested_by LEFT JOIN users v ON v.id = r.reviewed_by
       WHERE $1 OR r.requested_by = $2
       ORDER BY (r.status = 'pending') DESC, r.id DESC LIMIT ${PAGE_SIZE} OFFSET $3`,
      [admin, user.id, (page - 1) * PAGE_SIZE],
    ),
    query("SELECT id, name FROM projects"),
  ]);
  return (
    <>
      <PageHeader
        title="សំណើសុំកែ"
        sub={admin ? "ពិនិត្យអ្វីដែលបុគ្គលិកសុំកែ។ ពេលអនុម័ត ទិន្នន័យ និងស្តុកកែដោយស្វ័យប្រវត្តិ។" : "បើបញ្ចូលខុស សូមបើកទិន្នន័យនោះ រួចចុច «កែ» ដើម្បីផ្ញើសំណើ។"}
      />
      {!rows.length && <div className="card text-soft">មិនទាន់មានសំណើទេ។</div>}
      <ul className="space-y-4">
        {rows.map((r) => (
          <li key={r.id} className="card">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm text-soft">{REQUEST_ACTION[r.action]}, {ENTITY_LABEL[r.entity as Entity]}</p>
                <h2 className="break-words">{r.label}</h2>
              </div>
              <Badge tone={REQUEST_STATUS[r.status].tone}>{REQUEST_STATUS[r.status].label}</Badge>
            </div>
            <ChangeList before={r.before} changes={r.changes} projects={projects} />
            <p className="mt-3 whitespace-pre-line"><span className="text-soft">មូលហេតុ៖</span> {r.reason}</p>
            <p className="text-sm text-soft">ស្នើដោយ {r.requester}, {time(r.requested_at)}</p>
            {r.reviewed_at && (
              <p className="text-sm text-soft">{REQUEST_STATUS[r.status].label}ដោយ {r.reviewer}, {time(r.reviewed_at)}{r.review_note && `៖ ${r.review_note}`}</p>
            )}
            {r.status === "pending" && (
              <div className="mt-4 border-t border-line pt-4">
                {admin ? (
                  <ActionForm action={reviewRequest.bind(null, r.id)}>
                    <input name="review_note" className="input" placeholder="កំណត់ចំណាំទៅបុគ្គលិក (មិនចាំបាច់)" aria-label="កំណត់ចំណាំទៅបុគ្គលិក" />
                    <div className="flex gap-2">
                      <button className="btn btn-main" name="decision" value="approved">អនុម័ត</button>
                      <button className="btn btn-bad" name="decision" value="rejected">បដិសេធ</button>
                    </div>
                  </ActionForm>
                ) : (
                  <ActionForm action={cancelRequest.bind(null, r.id)} submit="បោះបង់សំណើ" submitClass="btn" />
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      <Pager path="/requests" params={{}} page={page} total={rows[0]?.total ?? 0} />
    </>
  );
}
