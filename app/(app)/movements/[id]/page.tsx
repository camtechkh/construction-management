import { getT, pageTitle } from "@/lib/i18n";
import { notFound } from "next/navigation";
import { ChangeForm, Fold } from "@/components/change-form";
import { Fields } from "@/components/fields";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { fieldsFor } from "@/lib/fields";
import { MOVEMENT_TYPE } from "@/lib/format";
import { readId, type IdParams } from "@/lib/params";

export const generateMetadata = pageTitle("កែការចេញចូល");

export default async function Movement({ params }: IdParams) {
  const t = await getT();
  const user = await requireUser();
  const id = await readId(params);
  const [v] = await query(
    `SELECT v.*, abs(v.delta) AS qty, m.code, m.name, m.unit FROM movements v JOIN materials m ON m.id = v.material_id
     WHERE v.id = $1 AND NOT v.voided`,
    [id],
  );
  if (!v) notFound();
  return (
    <>
      <PageHeader title={t("កែ៖ {0}", v.name)} sub={t("{0}, {1}, គិតជា {2}", v.code, t(MOVEMENT_TYPE[v.type].label), v.unit)} />
      <div className="space-y-4">
        {v.type !== "adjust" && (
          <div className="card">
            <ChangeForm user={user} entity="movement" id={id} action="update" submit={t("រក្សាទុក")}>
              <Fields fields={fieldsFor("movement", v)} values={v} />
            </ChangeForm>
          </div>
        )}
        <Fold title={t("លុបប្រតិបត្តិការនេះ")}>
          <p>{t("ចំនួនក្នុងស្តុកនឹងត្រឡប់ទៅដូចមុនពេលបញ្ចូលប្រតិបត្តិការនេះ។ ប្រើវា បើបានជ្រើសរើសខុសសម្ភារៈ។")}</p>
          <ChangeForm user={user} entity="movement" id={id} action="delete" submit={t("លុបប្រតិបត្តិការនេះ")} />
        </Fold>
      </div>
    </>
  );
}
