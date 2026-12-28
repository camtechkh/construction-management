import { getT, pageTitle } from "@/lib/i18n";
import { notFound } from "next/navigation";
import { ChangeForm, Fold } from "@/components/change-form";
import { Fields } from "@/components/fields";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { fieldsFor } from "@/lib/fields";
import { readId, type IdParams } from "@/lib/params";

export const generateMetadata = pageTitle("កែការដ្ឋាន");

export default async function Edit({ params }: IdParams) {
  const t = await getT();
  const user = await requireUser();
  const id = await readId(params);
  const [row] = await query("SELECT * FROM projects WHERE id = $1 AND NOT archived", [id]);
  if (!row) notFound();
  return (
    <>
      <PageHeader title={t("កែការដ្ឋាន៖ {0}", row.name)} />
      <div className="space-y-4">
        <div className="card">
          <ChangeForm user={user} entity="project" id={id} action="update" submit={t("រក្សាទុក")}>
            <Fields fields={fieldsFor("project")} values={row} />
          </ChangeForm>
        </div>
        <Fold title={t("លុបការដ្ឋាននេះ")}>
          <p>{t("ការដ្ឋាននឹងលែងបង្ហាញសម្រាប់ជ្រើសរើស។ ប្រវត្តិចាស់ៗនៅរក្សាទុកដដែល។")}</p>
          <ChangeForm user={user} entity="project" id={id} action="delete" submit={t("លុបការដ្ឋាននេះ")} />
        </Fold>
      </div>
    </>
  );
}
