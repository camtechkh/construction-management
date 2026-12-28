import { getT, pageTitle } from "@/lib/i18n";
import { Truck } from "lucide-react";
import Link from "@/components/link";
import { CheckoutForm } from "@/components/checkout-form";
import { Fields } from "@/components/fields";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { fieldsFor } from "@/lib/fields";
import { today } from "@/lib/format";
import { asId, readSearch, type Search } from "@/lib/params";

export const generateMetadata = pageTitle("បើកគ្រឿងម៉ូទ័រចេញ");

export default async function Checkout({ searchParams }: { searchParams: Search }) {
  const t = await getT();
  await requireUser();
  const { params } = await readSearch(searchParams, ["t"]);
  const tools = await query(
    "SELECT id, code, name, concat_ws(' ', brand, model) AS sub, photo_id FROM tools WHERE NOT archived AND status = 'available' ORDER BY code",
  );
  return (
    <>
      <PageHeader icon={Truck} title={t("បើកគ្រឿងម៉ូទ័រចេញ")} sub={t("អាចបើកចេញច្រើនគ្រឿងក្នុងពេលតែមួយ សម្រាប់អ្នកយកប្រើម្នាក់។")} />
      {tools.length ? (
        <CheckoutForm tools={tools.map((x) => ({ id: x.id, label: `${x.code} ${x.name}`, sub: x.sub, photo: x.photo_id }))} initial={asId(params.t) ?? undefined}>
          <Fields fields={fieldsFor("loan")} values={{ out_date: today() }} />
        </CheckoutForm>
      ) : (
        <div className="card">
          <p className="mb-3">{t("គ្មានគ្រឿងម៉ូទ័រនៅក្នុងឃ្លាំងសម្រាប់បើកចេញទេ។")}</p>
          <Link className="btn" href="/tools">{t("មើលបញ្ជីគ្រឿងម៉ូទ័រ")}</Link>
        </div>
      )}
    </>
  );
}
