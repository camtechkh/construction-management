import { getT, pageTitle } from "@/lib/i18n";
import Link from "@/components/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { ChangeForm, Fold } from "@/components/change-form";
import { DateInput } from "@/components/date-input";
import { Fields } from "@/components/fields";
import { Details, PageHeader } from "@/components/ui";
import { returnTool } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { fieldsFor } from "@/lib/fields";
import { CONDITION, day, today } from "@/lib/format";
import { readId, type IdParams } from "@/lib/params";

export const generateMetadata = pageTitle("ការយកគ្រឿងម៉ូទ័រប្រើ");

export default async function Loan({ params }: IdParams) {
  const t = await getT();
  const user = await requireUser();
  const id = await readId(params);
  const [l] = await query(
    `SELECT l.*, t.code, t.name, p.name AS project, a.name AS out_by, b.name AS in_by
     FROM loans l JOIN tools t ON t.id = l.tool_id LEFT JOIN projects p ON p.id = l.project_id
     JOIN users a ON a.id = l.created_by LEFT JOIN users b ON b.id = l.returned_by
     WHERE l.id = $1 AND NOT l.voided`,
    [id],
  );
  if (!l) notFound();
  return (
    <>
      <PageHeader title={<><Link className="link" href={`/tools/${l.tool_id}`}>{l.code}</Link> {l.name}</>} sub={t("អ្នកយកប្រើ៖ {0}", l.borrower)} />
      <div className="space-y-4">
        {!l.returned_date && (
          <section className="card">
            <h2 className="mb-3">{t("កត់ត្រាការប្រគល់វិញ")}</h2>
            <ActionForm action={returnTool.bind(null, id)} submit={t("ទទួលចូលឃ្លាំងវិញ")}>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="in_date">{t("ថ្ងៃប្រគល់វិញ")}{" "}<span className="text-bad">*</span></label>
                  <DateInput id="in_date" name="returned_date" required defaultValue={today()} />
                </div>
                <div>
                  <label className="label" htmlFor="return_condition">{t("ស្ថានភាពពេលប្រគល់")}{" "}<span className="text-bad">*</span></label>
                  <select id="return_condition" name="return_condition" required defaultValue="" className="input">
                    <option value="" disabled>{t("សូមជ្រើសរើស")}</option>
                    {Object.entries(CONDITION).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="label" htmlFor="in_note">{t("កំណត់ចំណាំ")}</label>
                  <textarea id="in_note" name="return_note" rows={2} className="input" />
                </div>
              </div>
            </ActionForm>
          </section>
        )}
        <div className="card">
          <Details
            items={[
              [t("លេខទូរស័ព្ទ"), l.phone && <a className="link" href={`tel:${l.phone}`}>{l.phone}</a>],
              [t("ការដ្ឋាន"), l.project],
              [t("ថ្ងៃបើកចេញ"), `${day(l.out_date)} (${l.out_by})`],
              [t("ថ្ងៃត្រូវប្រគល់វិញ"), day(l.due_date)],
              [t("កំណត់ចំណាំ"), l.note],
              ...(l.returned_date
                ? ([
                    [t("ថ្ងៃប្រគល់វិញ"), `${day(l.returned_date)} (${l.in_by})`],
                    [t("ស្ថានភាពពេលប្រគល់"), t(CONDITION[l.return_condition])],
                    [t("កំណត់ចំណាំពេលប្រគល់"), l.return_note],
                  ] as [string, string][])
                : []),
            ]}
          />
        </div>
        <Fold title={t("កែព័ត៌មាន")}>
          <ChangeForm user={user} entity="loan" id={id} action="update" submit={t("រក្សាទុក")}>
            <Fields fields={fieldsFor("loan", l)} values={l} />
          </ChangeForm>
        </Fold>
        {l.returned_date && (
          <Fold title={t("លុបការប្រគល់វិញ")}>
            <p>{t("ប្រើពេលកត់ត្រាការប្រគល់ខុសគ្រឿង។ គ្រឿងម៉ូទ័រនេះនឹងត្រឡប់ទៅ «កំពុងប្រើក្រៅឃ្លាំង» វិញ។")}</p>
            <ChangeForm user={user} entity="loan" id={id} action="undo_return" submit={t("លុបការប្រគល់វិញ")} />
          </Fold>
        )}
        <Fold title={t("លុបកំណត់ត្រានេះទាំងស្រុង")}>
          <p>{t("ប្រើពេលបើកចេញខុសគ្រឿង។")}{" "}{!l.returned_date && t("គ្រឿងម៉ូទ័រនឹងត្រឡប់ចូលឃ្លាំងវិញ។")}</p>
          <ChangeForm user={user} entity="loan" id={id} action="delete" submit={t("លុបកំណត់ត្រា")} />
        </Fold>
      </div>
    </>
  );
}
