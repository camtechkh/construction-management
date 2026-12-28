import Link from "next/link";
import { notFound } from "next/navigation";
import { idOf, RecordPage, Related, Tiles } from "@/components/shared/record-page";
import { Status } from "@/components/shared/status";
import { Button } from "@/components/ui/button";
import { requirePage } from "@/lib/auth";
import { D } from "@/lib/calculations";
import { getT } from "@/lib/i18n";
import { can } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { formatMoney, formatNumber } from "@/lib/utils";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage("inventory.view");
  const [t, id] = [await getT(), await idOf(params)];
  const m = await prisma.material.findUnique({ where: { id }, include: { unit: true, balances: true } });
  if (!m) notFound();
  const { unit, balances, ...record } = m;
  const b = balances[0];
  const left = D(b?.quantityOnHand).minus(b?.reservedQuantity ?? 0);
  const q = (v: unknown) => `${formatNumber(v as number)} ${unit.symbol}`;
  return (
    <RecordPage
      master="material" record={record} name={`${m.code} ${t.nameOf(m)}`} listLabel="nav.materials" user={user} t={t}
      title={<>{m.code} {t.nameOf(m)} <Status value={m.status} label={t(`status.${m.status}`)} /></>}
      actions={<>
        {can(user, "stock_in.create") && <Button asChild variant="outline" className="h-10"><Link href={`/stock-in/new?materialId=${id}`}>{t("nav.stockIn")}</Link></Button>}
        {can(user, "stock_out.create") && <Button asChild variant="outline" className="h-10"><Link href={`/stock-out/new?materialId=${id}`}>{t("nav.stockOut")}</Link></Button>}
      </>}
    >
      <Tiles items={[[t("f.onHand"), q(b?.quantityOnHand ?? 0)], [t("f.reserved"), q(b?.reservedQuantity ?? 0)], [t("f.available"), q(left), D(m.minStock).gt(0) && left.lt(m.minStock)], ...(can(user, "cost.view") ? [[t("f.averageCost"), formatMoney(b?.averageCost ?? 0)], [t("f.stockValue"), formatMoney(b?.totalValue ?? 0)]] as [string, string][] : [])]} />
      <Related list="movements" title="tab.movements" params={{ materialId: id }} more={`/warehouse/movements?materialId=${id}`} user={user} t={t} />
      <Related list="purchaseHistory" title="tab.history" where={{ materialId: id }} user={user} t={t} />
    </RecordPage>
  );
}
