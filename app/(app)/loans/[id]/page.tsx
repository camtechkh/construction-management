import type { Metadata } from "next";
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

export const metadata: Metadata = { title: "ការយកគ្រឿងម៉ូទ័រប្រើ" };

export default async function Loan({ params }: IdParams) {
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
      <PageHeader title={<><Link className="link" href={`/tools/${l.tool_id}`}>{l.code}</Link> {l.name}</>} sub={`អ្នកយកប្រើ៖ ${l.borrower}`} />
      <div className="space-y-4">
        {!l.returned_date && (
          <section className="card">
            <h2 className="mb-3">កត់ត្រាការប្រគល់វិញ</h2>
            <ActionForm action={returnTool.bind(null, id)} submit="ទទួលចូលឃ្លាំងវិញ">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="in_date">ថ្ងៃប្រគល់វិញ <span className="text-bad">*</span></label>
                  <DateInput id="in_date" name="returned_date" required defaultValue={today()} />
                </div>
                <div>
                  <label className="label" htmlFor="return_condition">ស្ថានភាពពេលប្រគល់ <span className="text-bad">*</span></label>
                  <select id="return_condition" name="return_condition" required defaultValue="" className="input">
                    <option value="" disabled>សូមជ្រើសរើស</option>
                    {Object.entries(CONDITION).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="label" htmlFor="in_note">កំណត់ចំណាំ</label>
                  <textarea id="in_note" name="return_note" rows={2} className="input" />
                </div>
              </div>
            </ActionForm>
          </section>
        )}
        <div className="card">
          <Details
            items={[
              ["លេខទូរស័ព្ទ", l.phone && <a className="link" href={`tel:${l.phone}`}>{l.phone}</a>],
              ["ការដ្ឋាន", l.project],
              ["ថ្ងៃបើកចេញ", `${day(l.out_date)} (${l.out_by})`],
              ["ថ្ងៃត្រូវប្រគល់វិញ", day(l.due_date)],
              ["កំណត់ចំណាំ", l.note],
              ...(l.returned_date
                ? ([
                    ["ថ្ងៃប្រគល់វិញ", `${day(l.returned_date)} (${l.in_by})`],
                    ["ស្ថានភាពពេលប្រគល់", CONDITION[l.return_condition]],
                    ["កំណត់ចំណាំពេលប្រគល់", l.return_note],
                  ] as [string, string][])
                : []),
            ]}
          />
        </div>
        <Fold title="កែព័ត៌មាន">
          <ChangeForm user={user} entity="loan" id={id} action="update" submit="រក្សាទុក">
            <Fields fields={fieldsFor("loan", l)} values={l} />
          </ChangeForm>
        </Fold>
        {l.returned_date && (
          <Fold title="លុបការប្រគល់វិញ">
            <p>ប្រើពេលកត់ត្រាការប្រគល់ខុសគ្រឿង។ គ្រឿងម៉ូទ័រនេះនឹងត្រឡប់ទៅ «កំពុងប្រើក្រៅឃ្លាំង» វិញ។</p>
            <ChangeForm user={user} entity="loan" id={id} action="undo_return" submit="លុបការប្រគល់វិញ" />
          </Fold>
        )}
        <Fold title="លុបកំណត់ត្រានេះទាំងស្រុង">
          <p>ប្រើពេលបើកចេញខុសគ្រឿង។ {!l.returned_date && "គ្រឿងម៉ូទ័រនឹងត្រឡប់ចូលឃ្លាំងវិញ។"}</p>
          <ChangeForm user={user} entity="loan" id={id} action="delete" submit="លុបកំណត់ត្រា" />
        </Fold>
      </div>
    </>
  );
}
