import Link from "next/link";
import { LockForm, OpenYear, PeriodButtons } from "@/components/settings/forms";
import { PageHeader, Panel } from "@/components/shared/page-header";
import { Status } from "@/components/shared/status";
import { requirePage } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { formatDate, formatDateTime, isoDate, today } from "@/lib/utils";

export default async function Page() {
  await requirePage("accounting.view");
  const [t, years, settings] = await Promise.all([getT(), prisma.fiscalYear.findMany({ orderBy: { startDate: "desc" }, include: { periods: { orderBy: { startDate: "asc" }, include: { closedBy: true, _count: { select: { depreciationRecordPeriod: true } } } } } }), getSettings()]);
  const now = today();
  const newest = years[0] ? years[0].startDate.getUTCFullYear() : Number(now.slice(0, 4)) - 1;
  return (
    <div className="space-y-4">
      <PageHeader title={t("tab.periods")}>{newest <= Number(now.slice(0, 4)) && <OpenYear year={newest + 1} />}</PageHeader>
      <Panel title={t("lock.title")}><p className="mb-3 text-muted-foreground">{t("lock.text")}</p><LockForm key={settings.booksLockedUntil} locked={settings.booksLockedUntil} today={now} /></Panel>
      <p className="text-muted-foreground">{t("hint.periods")}</p>
      {years.map((y) => (
        <section key={y.id}>
          <h2 className="mb-2 text-base font-semibold">{t("fiscalYear")} {y.name}</h2>
          <div className="overflow-x-auto rounded-lg border bg-card">
            <table className="grid-table">
              <thead><tr><th>{t("f.period")}</th><th>{t("f.from")}</th><th>{t("f.to")}</th><th>{t("f.status")}</th><th className="n">{t("report.depreciation")}</th><th>{t("f.closedBy")}</th><th>{t("report.profitLoss")}</th><th>{t("actions")}</th></tr></thead>
              <tbody>{y.periods.map((p) => {
                const [from, to] = [isoDate(p.startDate), isoDate(p.endDate)];
                return (
                  <tr key={p.id}>
                    <td className="font-medium">{p.periodName}</td><td className="whitespace-nowrap">{formatDate(from)}</td><td className="whitespace-nowrap">{formatDate(to)}</td><td><Status value={p.status} label={t(`status.${p.status}`)} /></td><td className="n">{p._count.depreciationRecordPeriod || ""}</td>
                    <td>{p.closedBy && `${p.closedBy.name} · ${formatDateTime(p.closedAt)}`}</td><td>{from <= now && <Link className="link" href={`/reports/profitLoss?from=${from}&to=${to}`}>{t("view")}</Link>}</td><td><PeriodButtons id={p.id} name={p.periodName} closed={p.status === "CLOSED"} started={from <= now} /></td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}
