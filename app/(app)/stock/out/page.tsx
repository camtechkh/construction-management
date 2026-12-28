import { getT, pageTitle } from "@/lib/i18n";
import { PackageMinus } from "lucide-react";
import Link from "@/components/link";
import { Fields } from "@/components/fields";
import { SlipForm, type MaterialOption } from "@/components/slip-form";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { fieldsFor } from "@/lib/fields";
import { num, today } from "@/lib/format";
import { asId, readSearch, type Search } from "@/lib/params";

export const generateMetadata = pageTitle("បើកសម្ភារៈចេញ");

export default async function StockOut({ searchParams }: { searchParams: Search }) {
  const t = await getT();
  await requireUser();
  const { params } = await readSearch(searchParams, ["m"]);
  const rows = await query("SELECT id, code, name, unit, qty, photo_id FROM materials WHERE NOT archived AND qty > 0 ORDER BY name");
  const materials: MaterialOption[] = rows.map((m) => ({
    id: m.id,
    label: `${m.name} (${m.code})`,
    sub: t("ក្នុងស្តុក {0} {1}", num(m.qty), m.unit),
    photo: m.photo_id,
    unit: m.unit,
    qty: m.qty,
  }));
  const fields = fieldsFor("movement", { type: "out" }).filter((f) => f.key !== "qty" && f.key !== "unit_price");
  return (
    <>
      <PageHeader icon={PackageMinus} title={t("បើកសម្ភារៈចេញ")} sub={t("ប័ណ្ណមួយអាចមានសម្ភារៈច្រើនមុខ។ សូមបំពេញអ្នកទទួល ឬការដ្ឋាន។")} />
      {materials.length ? (
        <SlipForm type="out" materials={materials} initial={asId(params.m) ?? undefined}>
          <Fields fields={fields} values={{ date: today() }} />
        </SlipForm>
      ) : (
        <div className="card">
          <p className="mb-3">{t("មិនទាន់មានសម្ភារៈក្នុងស្តុកសម្រាប់បើកចេញទេ។")}</p>
          <Link className="btn btn-main" href="/stock/in">{t("ទទួលសម្ភារៈចូល")}</Link>
        </div>
      )}
    </>
  );
}
