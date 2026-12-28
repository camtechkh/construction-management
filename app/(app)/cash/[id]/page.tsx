import { Wallet } from "lucide-react";
import { notFound } from "next/navigation";
import { ChangeForm, Fold } from "@/components/change-form";
import { Fields } from "@/components/fields";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { fieldsFor } from "@/lib/fields";
import { CASH_KIND } from "@/lib/format";
import { getT, pageTitle } from "@/lib/i18n";
import { readId, type IdParams } from "@/lib/params";

export const generateMetadata = pageTitle("កែចំណូល ចំណាយ");

export default async function EditCash({ params }: IdParams) {
  const [t, user, id] = await Promise.all([getT(), requireUser(), readId(params)]);
  const [m] = await query("SELECT m.*, i.code AS invoice FROM cash m LEFT JOIN invoices i ON i.id = m.invoice_id WHERE m.id = $1 AND NOT m.voided", [id]);
  if (!m) notFound();
  return (
    <>
      <PageHeader icon={Wallet} title={t("កែ៖ {0}", t(CASH_KIND[m.kind].label))} sub={m.invoice} />
      <div className="space-y-4">
        <div className="card">
          <ChangeForm user={user} entity="cash" id={id} action="update" submit={t("រក្សាទុក")}>
            <Fields fields={fieldsFor("cash", m)} values={m} />
          </ChangeForm>
        </div>
        <Fold title={t("លុបកំណត់ត្រា")}>
          <ChangeForm user={user} entity="cash" id={id} action="delete" submit={t("លុបកំណត់ត្រា")} />
        </Fold>
      </div>
    </>
  );
}
