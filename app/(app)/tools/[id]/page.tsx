import { getT, pageTitle } from "@/lib/i18n";
import Link from "@/components/link";
import { notFound } from "next/navigation";
import { Pencil, Truck, Undo2 } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { Fold } from "@/components/change-form";
import { LoanTable } from "@/components/loan-table";
import { Picture } from "@/components/photo";
import { Badge, Details, PageHeader } from "@/components/ui";
import { setToolStatus } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { time, TOOL_STATUS } from "@/lib/format";
import { listLoans } from "@/lib/lists";
import { readId, type IdParams } from "@/lib/params";

export const generateMetadata = pageTitle("គ្រឿងម៉ូទ័រ");

export default async function Tool({ params }: IdParams) {
  const t = await getT();
  const user = await requireUser();
  const id = await readId(params);
  const [[x], loans, events] = await Promise.all([
    query("SELECT * FROM tools WHERE id = $1", [id]),
    listLoans({ tool: id, show: "all" }, 50, 0),
    query(
      `SELECT a.id, a.action, a.detail, a.at, u.name FROM audit_log a JOIN users u ON u.id = a.user_id
       WHERE a.entity = 'tool' AND a.entity_id = $1 AND a.detail ? 'note' ORDER BY a.at DESC LIMIT 20`,
      [id],
    ),
  ]);
  if (!x) notFound();
  const open = loans.find((l) => !l.returned_date && !l.voided);
  const choices = [
    ["available", x.status === "repair" ? t("ជួសជុលរួច ត្រឡប់ចូលឃ្លាំង") : t("ត្រឡប់ចូលឃ្លាំង")],
    ["repair", t("ដាក់ជួសជុល")],
    ["lost", t("បាត់ / ឈប់ប្រើ")],
  ].filter(([s]) => s !== x.status && (user.role === "admin" || (s !== "lost" && x.status !== "lost")));
  return (
    <>
      <PageHeader title={x.name} sub={<>{t("លេខកូដ")}{" "}<strong className="text-ink">{x.code}</strong></>}>
        {!x.archived && (
          <>
            {x.status === "available" && <Link className="btn btn-main" href={`/checkout?t=${id}`}><Truck aria-hidden /> {t("បើកចេញប្រើ")}</Link>}
            {open && <Link className="btn btn-main" href={`/loans/${open.id}`}><Undo2 aria-hidden /> {t("ប្រគល់វិញ")}</Link>}
            <Link className="btn" href={`/tools/${id}/edit`}><Pencil aria-hidden /> {t("កែ")}</Link>
          </>
        )}
      </PageHeader>
      <div className="space-y-6">
        <div className="card flex flex-col gap-5 md:flex-row">
          <Picture id={x.photo_id} name={x.name} />
          <div className="min-w-0 flex-1">
          <p className="mb-4">
            {x.archived ? <Badge tone="muted">{t("បានលុប")}</Badge> : <Badge tone={TOOL_STATUS[x.status].tone}>{t(TOOL_STATUS[x.status].label)}</Badge>}
          </p>
          <Details items={[[t("ប្រភេទ"), x.category], [t("ម៉ាក / ម៉ូដែល"), [x.brand, x.model].filter(Boolean).join(" ") || null], [t("លេខស៊េរី"), x.serial_no], [t("ទីតាំងក្នុងឃ្លាំង"), x.location], [t("កំណត់ចំណាំ"), x.note]]} />
          </div>
        </div>
        {!x.archived && x.status !== "out" && choices.length > 0 && (
          <Fold title={t("ប្ដូរស្ថានភាព (ជួសជុល / បាត់)")}>
            <ActionForm action={setToolStatus.bind(null, id)} submit={t("រក្សាទុក")}>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="status">{t("ស្ថានភាពថ្មី")}</label>
                  <select id="status" name="status" className="input">
                    {choices.map(([s, label]) => <option key={s} value={s}>{label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="status-note">{t("កំណត់ចំណាំ")}</label>
                  <input id="status-note" name="note" className="input" placeholder={t("ឧ. កន្លែងជួសជុល, តម្លៃ")} />
                </div>
              </div>
            </ActionForm>
          </Fold>
        )}
        <section>
          <h2 className="mb-2">{t("ប្រវត្តិយកប្រើ")}</h2>
          <LoanTable rows={loans} hideTool empty={t("មិនទាន់មានអ្នកយកប្រើទេ។")} />
        </section>
        {events.length > 0 && (
          <section>
            <h2 className="mb-2">{t("ប្រវត្តិជួសជុល និងស្ថានភាព")}</h2>
            <ul className="card divide-y divide-line py-1!">
              {events.map((e) => (
                <li key={e.id} className="py-2">
                  {t(e.action)}{e.detail.note && `: ${e.detail.note}`}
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
