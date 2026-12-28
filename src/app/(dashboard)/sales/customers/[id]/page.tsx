import Link from "next/link";
import { notFound } from "next/navigation";
import { idOf, RecordPage, Related, Tiles } from "@/components/shared/record-page";
import { Status } from "@/components/shared/status";
import { Button } from "@/components/ui/button";
import { requirePage } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { prisma } from "@/lib/prisma";
import { formatMoney } from "@/lib/utils";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage("sale.create");
  const [t, id] = [await getT(), await idOf(params)];
  const [c, sums] = await Promise.all([prisma.customer.findUnique({ where: { id } }), prisma.customerReceivable.aggregate({ where: { customerId: id, status: "APPROVED" }, _sum: { total: true, paid: true, balance: true } })]);
  if (!c) notFound();
  return (
    <RecordPage
      master="customer" record={c} name={`${c.code} ${c.name}`} listLabel="tab.customers" user={user} t={t} title={<>{c.code} {c.name} <Status value={c.status} label={t(`status.${c.status}`)} /></>}
      actions={<Button asChild className="h-10"><Link href={`/sales/invoices/new?customerId=${id}`}>{t("doc.CUSTOMER_INVOICE")}</Link></Button>}
    >
      <Tiles items={[[t("f.sold"), formatMoney(sums._sum.total ?? 0)], [t("f.paid"), formatMoney(sums._sum.paid ?? 0)], [t("f.balance"), formatMoney(sums._sum.balance ?? 0), Number(sums._sum.balance) > 0]]} />
      <Related list="CUSTOMER_INVOICE" title="tab.invoices" params={{ customerId: id }} more={`/sales/invoices?customerId=${id}`} user={user} t={t} />
      <Related list="CUSTOMER_PAYMENT" title="tab.receipts" params={{ customerId: id }} more={`/sales/receipts?customerId=${id}`} user={user} t={t} />
    </RecordPage>
  );
}
