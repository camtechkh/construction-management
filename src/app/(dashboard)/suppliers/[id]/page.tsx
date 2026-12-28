import Link from "next/link";
import { notFound } from "next/navigation";
import { idOf, RecordPage, Related, Tiles } from "@/components/shared/record-page";
import { Status } from "@/components/shared/status";
import { Button } from "@/components/ui/button";
import { requirePage } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { can } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { formatMoney } from "@/lib/utils";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage("purchase.view");
  const [t, id] = [await getT(), await idOf(params)];
  const [s, sums] = await Promise.all([prisma.supplier.findUnique({ where: { id } }), prisma.supplierInvoice.aggregate({ where: { supplierId: id, status: { not: "CANCELLED" } }, _sum: { total: true, paidAmount: true, balance: true } })]);
  if (!s) notFound();
  const by = { supplierId: id };
  return (
    <RecordPage
      master="supplier" record={s} name={`${s.code} ${s.name}`} listLabel="nav.suppliers" user={user} t={t} title={<>{s.code} {s.name} <Status value={s.status} label={t(`status.${s.status}`)} /></>}
      actions={can(user, "purchase.create") && <Button asChild variant="outline" className="h-10"><Link href={`/purchases/orders/new?supplierId=${id}`}>{t("doc.PURCHASE_ORDER")}</Link></Button>}
    >
      <Tiles items={[[t("f.purchased"), formatMoney(sums._sum.total ?? 0)], [t("f.paidAmount"), formatMoney(sums._sum.paidAmount ?? 0)], [t("f.balance"), formatMoney(sums._sum.balance ?? 0), Number(sums._sum.balance) > 0]]} />
      <Related list="supplierInvoices" title="tab.supplierInvoices" params={by} more={`/purchases/invoices?supplierId=${id}`} user={user} t={t} />
      <Related list="SUPPLIER_PAYMENT" title="tab.payments" params={by} more={`/purchases/payments?supplierId=${id}`} user={user} t={t} />
      <Related list="PURCHASE_ORDER" title="tab.orders" params={by} more={`/purchases/orders?supplierId=${id}`} user={user} t={t} />
      <Related list="GOODS_RECEIPT" title="doc.GOODS_RECEIPT.list" params={by} more={`/stock-in?supplierId=${id}`} user={user} t={t} />
    </RecordPage>
  );
}
