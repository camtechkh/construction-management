import QR from "qrcode";
import { Labels } from "@/components/print/labels";
import { flat } from "@/components/shared/pages";
import { requirePage } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { letterhead } from "@/lib/paper";
import { prisma } from "@/lib/prisma";
import { siteUrl } from "@/lib/site";
import { today } from "@/lib/utils";
import { isUuid } from "@/lib/validations";
import { runList } from "@/modules/lists";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePage("inventory.view");
  const [t, query, site] = [await getT(), await flat(searchParams), await siteUrl()];
  const ids = isUuid(query.id) ? [query.id] : (await runList("equipment", query, { t, user }, { all: 420 })).rows.map((r) => r.id);
  const [machines, codes, { company }] = await Promise.all([prisma.equipment.findMany({ where: { id: { in: ids } }, orderBy: { code: "asc" } }), prisma.qrCode.findMany({ where: { entityType: "equipment", entityId: { in: ids } } }), letterhead(t)]);
  const labels = await Promise.all(machines.flatMap((m) => {
    const code = codes.find((c) => c.entityId === m.id);
    // The code holds only an address with a random token. What it opens still needs signing in.
    return code ? [QR.toString(`${site}/q/${code.qrToken}`, { type: "svg", margin: 0 }).then((svg) => ({ id: m.id, code: m.code, name: t.nameOf(m), serial: m.serialNumber ?? "", svg }))] : [];
  }));
  return <Labels labels={labels} company={company.name} file={`qr-${labels.length === 1 ? labels[0].code : today()}`} />;
}
