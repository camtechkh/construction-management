import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChangeForm, Fold } from "@/components/change-form";
import { Fields } from "@/components/fields";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { fieldsFor } from "@/lib/fields";
import { readId, type IdParams } from "@/lib/params";

export const metadata: Metadata = { title: "កែសម្ភារៈ" };

export default async function Edit({ params }: IdParams) {
  const user = await requireUser();
  const id = await readId(params);
  const [row] = await query("SELECT * FROM materials WHERE id = $1 AND NOT archived", [id]);
  if (!row) notFound();
  return (
    <>
      <PageHeader title={`កែសម្ភារៈ៖ ${row.name}`} sub={row.code} />
      <div className="space-y-4">
        <div className="card">
          <ChangeForm user={user} entity="material" id={id} action="update" submit="រក្សាទុក">
            <Fields fields={fieldsFor("material")} values={row} />
          </ChangeForm>
        </div>
        <Fold title="លុបសម្ភារៈនេះ">
          <p>លុបបានតែពេលស្តុកស្មើ 0 ប៉ុណ្ណោះ។ ប្រវត្តិចេញចូលចាស់ៗនៅរក្សាទុកដដែល។</p>
          <ChangeForm user={user} entity="material" id={id} action="delete" submit="លុបសម្ភារៈនេះ" />
        </Fold>
      </div>
    </>
  );
}
