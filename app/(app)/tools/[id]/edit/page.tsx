import { getT, pageTitle } from "@/lib/i18n";
import { notFound } from "next/navigation";
import { ChangeForm, Fold } from "@/components/change-form";
import { Fields } from "@/components/fields";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { fieldsFor } from "@/lib/fields";
import { readId, type IdParams } from "@/lib/params";

export const generateMetadata = pageTitle("កែគ្រឿងម៉ូទ័រ");

export default async function Edit({ params }: IdParams) {
  const t = await getT();
  const user = await requireUser();
  const id = await readId(params);
  const [row] = await query("SELECT * FROM tools WHERE id = $1 AND NOT archived", [id]);
  if (!row) notFound();
  return (
    <>
      <PageHeader title={t("កែគ្រឿងម៉ូទ័រ៖ {0}", row.name)} sub={row.code} />
      <div className="space-y-4">
        <div className="card">
          <ChangeForm user={user} entity="tool" id={id} action="update" submit={t("រក្សាទុក")}>
            <Fields fields={fieldsFor("tool")} values={row} />
          </ChangeForm>
        </div>
        <Fold title={t("លុបគ្រឿងម៉ូទ័រនេះ")}>
          <p>{t("មិនអាចលុបពេលកំពុងប្រើក្រៅឃ្លាំងទេ។ ប្រវត្តិយកប្រើចាស់ៗនៅរក្សាទុកដដែល។")}</p>
          <ChangeForm user={user} entity="tool" id={id} action="delete" submit={t("លុបគ្រឿងម៉ូទ័រនេះ")} />
        </Fold>
      </div>
    </>
  );
}
