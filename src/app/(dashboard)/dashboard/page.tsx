import Link from "next/link";
import { ArrowDownToLine, ArrowUpFromLine, CornerDownLeft, ClipboardList, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { MonthChart, RankChart } from "@/components/dashboard/charts";
import { PageHeader, Panel } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { requirePage } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { can } from "@/lib/permissions";
import { formatDate, formatMoney, formatNumber, today } from "@/lib/utils";
import { dashboard, type Point } from "@/modules/dashboard";

export default async function Page() {
  const user = await requirePage("dashboard.view");
  const t = await getT();
  const { kpi, charts, alerts, cost, buy, books } = await dashboard(user, t);
  const cards: [string, string, string, boolean?][] = [
    ["items", formatNumber(kpi.items), "/materials"], ["quantity", formatNumber(kpi.quantity), "/materials?status=IN_STOCK"], ["equipment", formatNumber(kpi.equipment), "/equipment"], ["available", formatNumber(kpi.available), "/equipment?status=AVAILABLE"],
    ["inUse", formatNumber(kpi.inUse), "/equipment/assignments?status=ACTIVE"], ["overdue", formatNumber(kpi.overdue), "/equipment/assignments?status=OVERDUE", kpi.overdue > 0], ["pending", formatNumber(kpi.pending), "/approvals?status=PENDING", kpi.pending > 0], ["low", formatNumber(kpi.low), "/materials?status=LOW", kpi.low > 0],
    ...(cost ? [["value", formatMoney(kpi.value), books ? "/reports/inventoryValuation" : "/materials"] as [string, string, string]] : []),
    ...(buy ? [["purchases", formatMoney(kpi.purchases), "/purchases"] as [string, string, string]] : []),
    ...(cost ? [["issues", formatMoney(kpi.issues), "/stock-out"] as [string, string, string]] : []),
    ...(books ? [["maintenance", formatMoney(kpi.maintenance), "/maintenance"] as [string, string, string]] : []),
  ];
  const quick = [["stock_in.create", "/stock-in/new", "doc.GOODS_RECEIPT", ArrowDownToLine], ["stock_out.create", "/stock-out/new", "doc.STOCK_ISSUE", ArrowUpFromLine], ["return.create", "/returns/new", "doc.EQUIPMENT_RETURN", CornerDownLeft], ["reservation.create", "/reservations/new", "doc.STOCK_RESERVATION", ClipboardList]] as const;
  const ranks: [string, Point[], boolean, boolean][] = [["categories", charts.categories, cost, true], ["status", charts.status, true, false], ["projects", charts.projects, cost, true], ["expenses", charts.expenses, books, true]];
  const quiet = !alerts.low.length && !alerts.overdue.length && !alerts.due.length && !kpi.pending && !alerts.repair && !alerts.damaged && !alerts.lost;
  return (
    <>
      <PageHeader title={t("nav.dashboard")} note={formatDate(today())}>
        {quick.filter(([p]) => can(user, p)).map(([, href, label, I]) => <Button key={href} asChild variant="outline" className="h-10"><Link href={href}><I /> {t(label)}</Link></Button>)}
      </PageHeader>
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
        {cards.map(([key, value, href, alert]) => (
          <Link key={key} href={href} className={`rounded-lg border bg-card px-4 py-3 hover:border-ring hover:bg-accent/40 ${alert ? "border-l-4 border-l-[#d9962a]" : ""}`}>
            <span className="block text-muted-foreground">{t(`kpi.${key}`)}</span>
            <span className="block text-xl font-semibold sm:text-2xl">{value}</span>
          </Link>
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="grid min-w-0 gap-4 md:grid-cols-2 xl:col-span-2">
          <Panel title={t(cost ? "chart.stock" : "chart.stockQty")} className="min-w-0 md:col-span-2"><MonthChart data={charts.stock} money={cost} name="" /></Panel>
          {buy && <Panel title={t("chart.purchases")} className="min-w-0"><MonthChart data={charts.purchases} money name={t("chart.purchases")} /></Panel>}
          {cost && <Panel title={t("chart.usage")} className="min-w-0"><MonthChart data={charts.usage} money name={t("chart.usage")} /></Panel>}
          {ranks.filter((r) => r[2]).map(([key, data, , money]) => <Panel key={key} title={t(`chart.${key}`)} className="min-w-0"><RankChart data={data} money={money} name={t(`chart.${key}`)} /></Panel>)}
        </div>
        <Panel title={<span className="flex items-center gap-2"><TriangleAlert className="size-5 text-warn" aria-hidden /> {t("alerts")}</span>} className="self-start">
          {quiet && <p className="text-muted-foreground">{t("noAlerts")}</p>}
          <div className="space-y-5">
            {kpi.pending > 0 && <Group title={t("kpi.pending")} href="/approvals?status=PENDING" count={kpi.pending} />}
            {alerts.overdue.length > 0 && <Group title={t("kpi.overdue")} href="/equipment/assignments?status=OVERDUE" count={kpi.overdue}>{alerts.overdue.map((a) => <Line key={a.id} href={`/equipment/${a.id}`} name={a.name} note={`${a.who} · ${formatDate(a.date)}`} />)}</Group>}
            {alerts.low.length > 0 && <Group title={t("kpi.low")} href="/materials?status=LOW" count={kpi.low}>{alerts.low.map((a) => <Line key={a.id} href={`/materials/${a.id}`} name={a.name} note={t("lowNote", { left: formatNumber(a.left), min: formatNumber(a.min), unit: a.unit })} />)}</Group>}
            {alerts.due.length > 0 && <Group title={t("alert.due")} href="/purchases/invoices?status=OVERDUE" count={alerts.dueCount}>{alerts.due.map((a) => <Line key={a.id} href="/purchases/invoices?status=OVERDUE" name={`${a.no} ${a.name}`} note={`${formatMoney(a.balance)} · ${formatDate(a.date)}`} />)}</Group>}
            {(["UNDER_REPAIR", "DAMAGED", "LOST"] as const).map((s) => { const n = { UNDER_REPAIR: alerts.repair, DAMAGED: alerts.damaged, LOST: alerts.lost }[s]; return n > 0 && <Group key={s} title={`${t("nav.equipment")}: ${t(`status.${s}`)}`} href={`/equipment?status=${s}`} count={n} />; })}
          </div>
        </Panel>
      </div>
    </>
  );
}
function Group({ title, href, count, children }: { title: string; href: string; count: number; children?: ReactNode }) {
  return (
    <div>
      <Link href={href} className="flex items-center justify-between gap-3 border-b pb-1 font-medium hover:text-primary"><span>{title}</span><span className="rounded bg-[#fdf3df] px-2 text-warn">{count}</span></Link>
      {children && <ul>{children}</ul>}
    </div>
  );
}
function Line({ href, name, note }: { href: string; name: string; note: string }) {
  return <li><Link href={href} className="block border-b py-1.5 last:border-0 hover:bg-accent/50"><span className="block">{name}</span><span className="block text-xs text-muted-foreground">{note}</span></Link></li>;
}
