import { Check, ClipboardCheck, X } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { ChangeList } from "@/components/change-list";
import { FilterBar } from "@/components/filter-bar";
import { Badge, ExportBar, PageHeader, PAGE_SIZE, Pager } from "@/components/ui";
import { cancelRequest, reviewRequest } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { ENTITY_LABEL, type Entity } from "@/lib/fields";
import { REQUEST_ACTION, REQUEST_STATUS, time } from "@/lib/format";
import { getT, pageTitle } from "@/lib/i18n";
import { listRequests } from "@/lib/lists";
import { readSearch, type Search } from "@/lib/params";

export const generateMetadata = pageTitle("សំណើសុំកែ");

export default async function Requests({ searchParams }: { searchParams: Search }) {
  const t = await getT();
  const user = await requireUser();
  const admin = user.role === "admin";
  const { params, page } = await readSearch(searchParams, ["q", "type", "status", "from", "to"]);
  const [rows, projects] = await Promise.all([
    listRequests(params, admin ? null : user.id, PAGE_SIZE, (page - 1) * PAGE_SIZE),
    query("SELECT id, name FROM projects"),
  ]);
  return (
    <>
      <PageHeader
        icon={ClipboardCheck}
        title={t("សំណើសុំកែ")}
        sub={admin ? t("ពិនិត្យអ្វីដែលបុគ្គលិកសុំកែ។ ពេលអនុម័ត ទិន្នន័យ និងស្តុកកែដោយស្វ័យប្រវត្តិ។") : t("បើបញ្ចូលខុស សូមបើកទិន្នន័យនោះ រួចចុច «កែ» ដើម្បីផ្ញើសំណើ។")}
      >
        <ExportBar kind="requests" params={params} />
      </PageHeader>
      <FilterBar
        path="/requests"
        params={params}
        filters={[
          { type: "text", name: "q", label: t("ឈ្មោះ ឬលេខកូដ") },
          { type: "select", name: "type", label: t("ប្រភេទ"), options: Object.entries(ENTITY_LABEL).map(([k, v]) => [k, t(v)]) },
          { type: "select", name: "status", label: t("ស្ថានភាព"), options: Object.entries(REQUEST_STATUS).map(([k, v]) => [k, t(v.label)]) },
          { type: "date", name: "from", label: t("ពីថ្ងៃ") },
          { type: "date", name: "to", label: t("ដល់ថ្ងៃ") },
        ]}
      />
      {!rows.length && <div className="card text-soft">{t("គ្មានសំណើទេ។")}</div>}
      <ul className="space-y-4">
        {rows.map((r) => (
          <li key={r.id} className="card">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm text-soft">{t(REQUEST_ACTION[r.action])}, {t(ENTITY_LABEL[r.entity as Entity])}</p>
                <h2 className="break-words">{r.label}</h2>
              </div>
              <Badge tone={REQUEST_STATUS[r.status].tone}>{t(REQUEST_STATUS[r.status].label)}</Badge>
            </div>
            <ChangeList before={r.before} changes={r.changes} projects={projects} />
            <p className="mt-3 whitespace-pre-line"><span className="text-soft">{t("មូលហេតុ៖")}</span> {r.reason}</p>
            <p className="text-sm text-soft">{t("ស្នើដោយ")}{" "}{r.requester}, {time(r.requested_at)}</p>
            {r.reviewed_at && (
              <p className="text-sm text-soft">{t(REQUEST_STATUS[r.status].label)} {t("ដោយ")} {r.reviewer}, {time(r.reviewed_at)}{r.review_note && `: ${r.review_note}`}</p>
            )}
            {r.status === "pending" && (
              <div className="mt-4 border-t border-line pt-4">
                {admin ? (
                  <ActionForm action={reviewRequest.bind(null, r.id)}>
                    <input name="review_note" className="input" placeholder={t("កំណត់ចំណាំទៅបុគ្គលិក (មិនចាំបាច់)")} aria-label={t("កំណត់ចំណាំទៅបុគ្គលិក")} />
                    <div className="flex flex-wrap gap-2">
                      <button className="btn btn-main" name="decision" value="approved"><Check aria-hidden /> {t("អនុម័ត")}</button>
                      <button className="btn btn-bad" name="decision" value="rejected"><X aria-hidden /> {t("បដិសេធ")}</button>
                    </div>
                  </ActionForm>
                ) : (
                  <ActionForm action={cancelRequest.bind(null, r.id)} submit={t("បោះបង់សំណើ")} submitClass="btn" />
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      <Pager path="/requests" params={params} page={page} total={rows[0]?.total ?? 0} />
    </>
  );
}
