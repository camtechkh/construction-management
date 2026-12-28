import { Check, TriangleAlert } from "lucide-react";
import { PageHeader, Panel } from "@/components/shared/page-header";
import { Related, Tiles } from "@/components/shared/record-page";
import { requirePage } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { prisma, transaction } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { formatDate, formatMoney, today } from "@/lib/utils";
import { runReport } from "@/modules/reports";
import { reconcile } from "@/services/accounting.service";

export default async function Page() {
  const user = await requirePage("accounting.view");
  const t = await getT();
  const [check, month, cash, settings] = await Promise.all([
    transaction((tx) => reconcile(tx)), runReport("profitLoss", { from: `${today().slice(0, 7)}-01`, to: today() }, user, t),
    prisma.bankTransaction.aggregate({ _sum: { amountIn: true, amountOut: true } }), getSettings(),
  ]);
  const of = (key: string) => formatMoney(check.rows.find((r) => r.key === key)!.detail);
  const total = (i: number) => Number(month.sections[i].total!.amount);
  return (
    <div className="space-y-4">
      <PageHeader title={t("nav.accounting")} note={settings.booksLockedUntil ? t("lock.now", { date: formatDate(settings.booksLockedUntil) }) : undefined} />
      <Tiles items={[[t("report.cash"), formatMoney(Number(cash._sum.amountIn ?? 0) - Number(cash._sum.amountOut ?? 0))], [t("check.receivable"), of("receivable")], [t("check.payable"), of("payable")], [t("check.inventory"), of("inventory")]]} />
      <h2 className="text-base font-semibold">{t("thisMonth")}</h2>
      <Tiles items={[[t("report.totalIncome"), formatMoney(total(0))], [t("report.grossProfit"), formatMoney(total(1))], [t("report.totalExpense"), formatMoney(total(2))], [t("report.netProfit"), formatMoney(total(3)), total(3) < 0]]} />
      <Panel title={t("check.title")}>
        <p className="mb-3 text-muted-foreground">{t("check.text")}</p>
        <div className="overflow-x-auto rounded-md border"><table className="grid-table">
          <thead><tr><th>{t("f.account")}</th><th className="n">{t("check.detail")}</th><th className="n">{t("check.ledger")}</th><th>{t("f.status")}</th></tr></thead>
          <tbody>{check.rows.map((r) => <tr key={r.key}><td>{t(`check.${r.key}`)}</td><td className="n">{formatMoney(r.detail)}</td><td className="n">{formatMoney(r.ledger)}</td><td>{r.ok ? <span className="inline-flex items-center gap-1 text-ok"><Check className="size-4" aria-hidden /> {t("check.ok")}</span> : <span className="inline-flex items-center gap-1 text-destructive"><TriangleAlert className="size-4" aria-hidden /> {t("check.bad")}</span>}</td></tr>)}</tbody>
        </table></div>
      </Panel>
      <Related list="cashAccounts" title="tab.cashBank" more="/accounting/cash-bank" user={user} t={t} />
      <Related list="JOURNAL_ENTRY" title="tab.journals" more="/accounting/journals" user={user} t={t} />
    </div>
  );
}
