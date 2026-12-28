import Link from "next/link";
import { MasterActions } from "@/components/forms/master-buttons";
import { Details, PageHeader, Panel } from "@/components/shared/page-header";
import { Related, Tiles } from "@/components/shared/record-page";
import { Button } from "@/components/ui/button";
import { requirePage } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { can } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { formatMoney, formatNumber, plain } from "@/lib/utils";

export default async function Page() {
  const user = await requirePage("inventory.view");
  const [t, w, items, stock, machines, locations] = await Promise.all([getT(), prisma.warehouse.findFirstOrThrow(), prisma.material.count({ where: { status: "ACTIVE" } }), prisma.materialBalance.aggregate({ _sum: { totalValue: true } }), prisma.equipment.count({ where: { status: { not: "RETIRED" } } }), prisma.warehouseLocation.count({ where: { status: "ACTIVE" } })]);
  return (
    <>
      <PageHeader title={t.nameOf(w)} note={w.code}>
        {can(user, "opening.create") && <Button asChild variant="outline" className="h-10"><Link href="/warehouse/opening">{t("doc.OPENING_STOCK.list")}</Link></Button>}
        {can(user, "master.edit") && <MasterActions master="warehouse" id={w.id} name={w.code} initial={plain(w)} direct canDelete={false} />}
      </PageHeader>
      <div className="space-y-4">
        {(w.phone || w.address) && <Panel><Details rows={[[t("f.phone"), w.phone], [t("f.address"), w.address]]} /></Panel>}
        <Tiles items={[[t("kpi.items"), formatNumber(items)], [t("kpi.equipment"), formatNumber(machines)], [t("tab.locations"), formatNumber(locations)], ...(can(user, "cost.view") ? [[t("kpi.value"), formatMoney(stock._sum.totalValue ?? 0)] as [string, string]] : [])]} />
        <Related list="movements" title="tab.movements" more="/warehouse/movements" user={user} t={t} />
        <Related list="materials" title="stockStatus.LOW" params={{ status: "LOW" }} more="/materials?status=LOW" user={user} t={t} />
      </div>
    </>
  );
}
