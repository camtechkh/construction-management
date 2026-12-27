import type { Metadata } from "next";
import Link from "@/components/link";
import { Fields } from "@/components/fields";
import { SlipForm, type MaterialOption } from "@/components/slip-form";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { fieldsFor } from "@/lib/fields";
import { num, today } from "@/lib/format";
import { asId, readSearch, type Search } from "@/lib/params";

export const metadata: Metadata = { title: "ទទួលសម្ភារៈចូល" };

export default async function StockIn({ searchParams }: { searchParams: Search }) {
  await requireUser();
  const { params } = await readSearch(searchParams, ["m"]);
  const rows = await query("SELECT id, code, name, unit, qty FROM materials WHERE NOT archived ORDER BY name");
  const materials: MaterialOption[] = rows.map((m) => ({
    id: m.id,
    label: `${m.name} (${m.code})`,
    sub: `ក្នុងស្តុក ${num(m.qty)} ${m.unit}`,
    unit: m.unit,
    qty: m.qty,
  }));
  const fields = fieldsFor("movement", { type: "in" }).filter((f) => f.key !== "qty" && f.key !== "unit_price");
  return (
    <>
      <PageHeader title="ទទួលសម្ភារៈចូល" sub="ប័ណ្ណមួយអាចមានសម្ភារៈច្រើនមុខ។" />
      {materials.length ? (
        <SlipForm type="in" materials={materials} initial={asId(params.m) ?? undefined}>
          <Fields fields={fields} values={{ date: today() }} />
        </SlipForm>
      ) : (
        <div className="card">
          <p className="mb-3">មិនទាន់មានសម្ភារៈក្នុងបញ្ជីទេ។</p>
          <Link className="btn btn-main" href="/materials/new">បន្ថែមសម្ភារៈ</Link>
        </div>
      )}
    </>
  );
}
