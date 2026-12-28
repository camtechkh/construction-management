import Link from "next/link";
import { ArrowDownToLine, QrCode } from "lucide-react";
import { listPage } from "@/components/shared/pages";
import { Button } from "@/components/ui/button";
import { can } from "@/lib/permissions";
import { PrintLabels } from "@/components/print/print-labels";

// A machine enters the list through a goods receipt or the opening stock, so its cost is always in the books.
export default listPage("equipment", {
  path: "/equipment",
  actions: ({ user, t }) => (
    <>
      <PrintLabels icon={<QrCode />} label={t("qrLabels")} />
      {can(user, "opening.create") && <Button asChild variant="outline" className="h-10"><Link href="/warehouse/opening/new?itemType=EQUIPMENT">{t("addOwned")}</Link></Button>}
      {can(user, "stock_in.create") && <Button asChild className="h-10"><Link href="/stock-in/new?itemType=EQUIPMENT"><ArrowDownToLine /> {t("addBought")}</Link></Button>}
    </>
  ),
});
