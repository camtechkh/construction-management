import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChangeForm, Fold } from "@/components/change-form";
import { Fields } from "@/components/fields";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { fieldsFor } from "@/lib/fields";
import { MOVEMENT_TYPE } from "@/lib/format";
import { readId, type IdParams } from "@/lib/params";

export const metadata: Metadata = { title: "កែការចេញចូល" };

export default async function Movement({ params }: IdParams) {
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
      <PageHeader title={`កែ៖ ${v.name}`} sub={`${v.code}, ${MOVEMENT_TYPE[v.type].label}, គិតជា ${v.unit}`} />
      <div className="space-y-4">
        {v.type !== "adjust" && (
          <div className="card">
            <ChangeForm user={user} entity="movement" id={id} action="update" submit="រក្សាទុក">
              <Fields fields={fieldsFor("movement", v)} values={v} />
            </ChangeForm>
          </div>
        )}
        <Fold title="លុបប្រតិបត្តិការនេះ">
          <p>ចំនួនក្នុងស្តុកនឹងត្រឡប់ទៅដូចមុនពេលបញ្ចូលប្រតិបត្តិការនេះ។ ប្រើវា បើបានជ្រើសរើសខុសសម្ភារៈ។</p>
          <ChangeForm user={user} entity="movement" id={id} action="delete" submit="លុបប្រតិបត្តិការនេះ" />
        </Fold>
      </div>
    </>
  );
}
