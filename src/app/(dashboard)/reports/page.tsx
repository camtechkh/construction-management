import Link from "next/link";
import { FileText } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { requirePage } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { can } from "@/lib/permissions";
import { REPORTS } from "@/modules/reports";

export default async function Page() {
  const user = await requirePage("reports.view");
  const t = await getT();
  const mine = Object.entries(REPORTS).filter(([, r]) => can(user, r.permission));
  return (
    <>
      <PageHeader title={t("nav.reports")} />
      <div className="grid items-start gap-4 md:grid-cols-2">
        {(["stock", "project", "money", "statement"] as const).map((g) => {
          const list = mine.filter(([, r]) => r.group === g);
          return list.length > 0 && (
            <section key={g} className="rounded-lg border bg-card">
              <h2 className="border-b bg-secondary px-4 py-2 font-semibold">{t(`reportGroup.${g}`)}</h2>
              <ul>{list.map(([key]) => <li key={key} className="border-b last:border-0"><Link href={`/reports/${key}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-accent/60 hover:text-primary"><FileText className="size-4 text-muted-foreground" aria-hidden /> {t(`report.${key}`)}</Link></li>)}</ul>
            </section>
          );
        })}
      </div>
    </>
  );
}
