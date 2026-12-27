import type { Metadata } from "next";
import Link from "@/components/link";
import { CheckoutForm } from "@/components/checkout-form";
import { Fields } from "@/components/fields";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { fieldsFor } from "@/lib/fields";
import { today } from "@/lib/format";
import { asId, readSearch, type Search } from "@/lib/params";

export const metadata: Metadata = { title: "បើកគ្រឿងម៉ូទ័រចេញ" };

export default async function Checkout({ searchParams }: { searchParams: Search }) {
  await requireUser();
  const { params } = await readSearch(searchParams, ["t"]);
  const tools = await query(
    "SELECT id, code, name, concat_ws(' ', brand, model) AS sub FROM tools WHERE NOT archived AND status = 'available' ORDER BY code",
  );
  return (
    <>
      <PageHeader title="បើកគ្រឿងម៉ូទ័រចេញ" sub="អាចបើកចេញច្រើនគ្រឿងក្នុងពេលតែមួយ សម្រាប់អ្នកយកប្រើម្នាក់។" />
      {tools.length ? (
        <CheckoutForm tools={tools.map((t) => ({ id: t.id, label: `${t.code} ${t.name}`, sub: t.sub }))} initial={asId(params.t) ?? undefined}>
          <Fields fields={fieldsFor("loan")} values={{ out_date: today() }} />
        </CheckoutForm>
      ) : (
        <div className="card">
          <p className="mb-3">គ្មានគ្រឿងម៉ូទ័រនៅក្នុងឃ្លាំងសម្រាប់បើកចេញទេ។</p>
          <Link className="btn" href="/tools">មើលបញ្ជីគ្រឿងម៉ូទ័រ</Link>
        </div>
      )}
    </>
  );
}
