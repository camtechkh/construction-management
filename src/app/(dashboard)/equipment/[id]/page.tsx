import Link from "next/link";
import { notFound } from "next/navigation";
import { QrCode, Wrench } from "lucide-react";
import QR from "qrcode";
import { AddMaster, MasterActions } from "@/components/forms/master-buttons";
import { Panel } from "@/components/shared/page-header";
import { idOf, RecordPage, Related } from "@/components/shared/record-page";
import { Status } from "@/components/shared/status";
import { Button } from "@/components/ui/button";
import { requirePage } from "@/lib/auth";
import { D } from "@/lib/calculations";
import { getT } from "@/lib/i18n";
import { can } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { siteUrl } from "@/lib/site";
import { formatDate, formatMoney, plain } from "@/lib/utils";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage("inventory.view");
  const [t, id] = [await getT(), await idOf(params)];
  const [e, code] = await Promise.all([
    prisma.equipment.findUnique({ where: { id }, include: { currentProject: true, accessories: { orderBy: { accessoryName: "asc" } }, assignments: { where: { status: "ACTIVE" } }, fixedAssetEquipment: true } }),
    prisma.qrCode.findFirst({ where: { entityType: "equipment", entityId: id } }),
  ]);
  if (!e) notFound();
  const { currentProject, accessories, assignments, fixedAssetEquipment: asset, ...record } = e;
  const loan = assignments[0];
  const direct = can(user, "master.edit");
  const cost = can(user, "cost.view");
  const picture = code && (await QR.toString(`${await siteUrl()}/q/${code.qrToken}`, { type: "svg", margin: 1 }));
  return (
    <RecordPage
      master="equipment" record={record} name={`${e.code} ${t.nameOf(e)}`} listLabel="nav.equipment" user={user} t={t} canDelete={false}
      title={<>{e.code} {t.nameOf(e)} <Status value={e.status} label={t(`status.${e.status}`)} /></>}
      extra={[
        ...(loan ? [[t("f.currentHolder"), loan.issuedTo], [t("f.projectId"), t.nameOf(currentProject)], [t("f.issueDate"), formatDate(loan.issueDate)], [t("f.expectedReturnDate"), formatDate(loan.expectedReturnDate)]] as [string, string][] : []),
        ...(cost ? [[t("f.purchasePrice"), formatMoney(e.purchasePrice)]] as [string, string][] : []),
        ...(cost && asset ? [[t("f.bookValue"), formatMoney(D(asset.acquisitionCost).minus(asset.accumulatedDepreciation))]] as [string, string][] : []),
      ]}
      actions={<>
        {e.status === "AVAILABLE" && can(user, "stock_out.create") && <Button asChild className="h-10"><Link href={`/stock-out/new?equipmentId=${id}`}>{t("lend")}</Link></Button>}
        {loan && can(user, "return.create") && <Button asChild className="h-10"><Link href={`/returns/new?assignmentId=${loan.id}`}>{t("doc.EQUIPMENT_RETURN")}</Link></Button>}
        {["AVAILABLE", "DAMAGED", "UNDER_REPAIR"].includes(e.status) && can(user, "maintenance.create") && <Button asChild variant="outline" className="h-10"><Link href={`/maintenance/new?equipmentId=${id}`}><Wrench /> {t("doc.MAINTENANCE")}</Link></Button>}
        {["AVAILABLE", "DAMAGED", "LOST"].includes(e.status) && can(user, "accounting.manage") && <Button asChild variant="outline" className="h-10"><Link href={`/accounting/disposals/new?equipmentId=${id}`}>{t("doc.ASSET_DISPOSAL")}</Link></Button>}
      </>}
    >
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title={t("accessories")} action={can(user, "master.create") && <AddMaster small master="accessory" parentId={id} />}>
          {accessories.length ? (
            <ul>{accessories.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 border-b py-2 last:border-0">
                <span className={a.status === "INACTIVE" ? "text-muted-foreground line-through" : ""}>{a.accessoryName} × {a.quantity} · {t(`condition.${a.condition}`)}</span>
                {(direct || can(user, "edit_request.create")) && <MasterActions compact master="accessory" parentId={id} id={a.id} name={a.accessoryName} initial={plain(a)} direct={direct} />}
              </li>
            ))}</ul>
          ) : <p className="text-muted-foreground">{t("empty")}</p>}
        </Panel>
        {picture && (
          <Panel title="QR Code" action={<Button asChild size="sm" variant="outline"><Link href={`/print/qr?id=${id}`}><QrCode /> {t("printLabel")}</Link></Button>}>
            <div className="flex items-center gap-4"><div className="size-32 shrink-0 [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: picture }} /><p className="text-muted-foreground">{t("hint.qr")}</p></div>
          </Panel>
        )}
      </div>
      <Related list="assignments" title="loanHistory" where={{ equipmentId: id }} user={user} t={t} />
      <Related list="EQUIPMENT_RETURN" title="doc.EQUIPMENT_RETURN.list" where={{ items: { some: { equipmentId: id } } }} user={user} t={t} />
      <Related list="MAINTENANCE" title="doc.MAINTENANCE.list" where={{ equipmentId: id }} user={user} t={t} />
    </RecordPage>
  );
}
