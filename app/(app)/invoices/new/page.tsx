import { ShoppingCart } from "lucide-react";
import Link from "@/components/link";
import { SaleForm, type Goods } from "@/components/sale-form";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { num, today, usd } from "@/lib/format";
import { getT, pageTitle } from "@/lib/i18n";
import { asId, readSearch, type Search } from "@/lib/params";

export const generateMetadata = pageTitle("លក់ទំនិញ");

export default async function NewInvoice({ searchParams }: { searchParams: Search }) {
  const [t] = await Promise.all([getT(), requireUser()]);
  const { params } = await readSearch(searchParams, ["m", "c"]);
  const [rows, customers] = await Promise.all([
    query("SELECT id, code, name, brand, spec, unit, qty, sale_price, photo_id FROM materials WHERE NOT archived AND qty > 0 ORDER BY name"),
    query("SELECT id, code, name, phone FROM customers WHERE NOT archived ORDER BY name"),
  ]);
  const goods: Goods[] = rows.map((m) => ({
    id: m.id,
    label: `${[m.name, m.brand, m.spec].filter(Boolean).join(" ")} (${m.code})`,
    sub: `${t("ក្នុងស្តុក {0} {1}", num(m.qty), m.unit)}, ${usd(m.sale_price)}`,
    photo: m.photo_id,
    unit: m.unit,
    qty: m.qty,
    price: m.sale_price,
  }));
  return (
    <>
      <PageHeader icon={ShoppingCart} title={t("លក់ទំនិញ")} sub={t("ពេលរក្សាទុក ស្តុកនឹងកាត់ចេញដោយស្វ័យប្រវត្តិ។")} />
      {goods.length ? (
        <SaleForm
          goods={goods}
          customers={customers.map((c) => ({ id: c.id, label: `${c.name} (${c.code})`, sub: c.phone ?? undefined }))}
          today={today()}
          initial={asId(params.m) ?? undefined}
          customer={asId(params.c) ?? undefined}
        />
      ) : (
        <div className="card">
          <p className="mb-3">{t("មិនទាន់មានសម្ភារៈក្នុងស្តុកសម្រាប់បើកចេញទេ។")}</p>
          <Link className="btn btn-main" href="/stock/in">{t("ទទួលសម្ភារៈចូល")}</Link>
        </div>
      )}
    </>
  );
}
