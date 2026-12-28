import Link from "next/link";
import { notFound } from "next/navigation";
import { AddMaster, MasterActions } from "@/components/forms/master-buttons";
import { Panel } from "@/components/shared/page-header";
import { idOf, RecordPage, Related, Tiles } from "@/components/shared/record-page";
import { Status } from "@/components/shared/status";
import { Button } from "@/components/ui/button";
import { requirePage } from "@/lib/auth";
import { D, sum } from "@/lib/calculations";
import { getT } from "@/lib/i18n";
import { can } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { formatMoney, plain } from "@/lib/utils";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage("project.view");
  const [t, id] = [await getT(), await idOf(params)];
  const p = await prisma.project.findUnique({ where: { id }, include: { members: { orderBy: { userName: "asc" } }, budgets: true, usage: { select: { totalCost: true } }, expenses: { select: { amount: true, expenseType: true } } } });
  if (!p) notFound();
  const { members, budgets, usage, expenses, ...record } = p;
  const spent: Record<string, ReturnType<typeof D>> = { MATERIAL: sum(usage.map((u) => u.totalCost)), MAINTENANCE: sum(expenses.filter((e) => e.expenseType === "MAINTENANCE").map((e) => e.amount)), EXPENSE: sum(expenses.filter((e) => e.expenseType === "EXPENSE").map((e) => e.amount)) };
  const total = sum(Object.values(spent));
  const plan = sum(budgets.map((b) => b.budgetAmount));
  const direct = can(user, "master.edit");
  const books = can(user, "accounting.view");
  const by = { projectId: id };
  return (
    <RecordPage
      master="project" record={record} name={`${p.code} ${t.nameOf(p)}`} listLabel="nav.projects" user={user} t={t} title={<>{p.code} {t.nameOf(p)} <Status value={`P_${p.projectStatus}`} label={t(`projectStatus.${p.projectStatus}`)} /></>}
      actions={can(user, "stock_out.create") && <Button asChild variant="outline" className="h-10"><Link href={`/stock-out/new?projectId=${id}`}>{t("doc.STOCK_ISSUE")}</Link></Button>}
    >
      {books && (
        <>
          <Tiles items={[[t("f.projectCost"), formatMoney(total)], [t("f.budgetAmount"), formatMoney(plan)], [t("f.budgetLeft"), formatMoney(plan.minus(total)), plan.gt(0) && total.gt(plan)], [t("f.contractValue"), formatMoney(p.contractValue)]]} />
          <Panel title={t("budgetAndCost")} action={<AddMaster small master="projectBudget" parentId={id} />}>
            <div className="overflow-x-auto rounded-md border">
              <table className="grid-table">
                <thead><tr><th>{t("f.type")}</th><th className="n">{t("f.budgetAmount")}</th><th className="n">{t("f.projectCost")}</th><th className="n">{t("f.budgetLeft")}</th><th>{t("actions")}</th></tr></thead>
                <tbody>{Object.entries(spent).map(([k, v]) => {
                  const b = budgets.find((x) => x.budgetCategory === k);
                  return <tr key={k}><td>{t(`budget.${k}`)}</td><td className="n">{b && formatMoney(b.budgetAmount)}</td><td className="n">{formatMoney(v)}</td><td className={`n ${b && v.gt(b.budgetAmount) ? "font-semibold text-destructive" : ""}`}>{b && formatMoney(D(b.budgetAmount).minus(v))}</td><td>{b && <MasterActions compact master="projectBudget" parentId={id} id={b.id} name={t(`budget.${k}`)} initial={plain(b)} direct={direct} />}</td></tr>;
                })}</tbody>
              </table>
            </div>
          </Panel>
        </>
      )}
      <Panel title={t("members")} action={can(user, "master.create") && <AddMaster small master="projectMember" parentId={id} />}>
        {members.length ? <ul>{members.map((m) => (
          <li key={m.id} className="flex items-center justify-between gap-3 border-b py-2 last:border-0">
            <span className={m.status === "INACTIVE" ? "text-muted-foreground line-through" : ""}>{[m.userName, m.position, m.phone].filter(Boolean).join(" · ")}</span>
            {(direct || can(user, "edit_request.create")) && <MasterActions compact master="projectMember" parentId={id} id={m.id} name={m.userName} initial={plain(m)} direct={direct} />}
          </li>
        ))}</ul> : <p className="text-muted-foreground">{t("empty")}</p>}
      </Panel>
      <Related list="equipment" title="equipmentOnSite" params={by} more={`/equipment?projectId=${id}`} user={user} t={t} />
      <Related list="STOCK_ISSUE" title="doc.STOCK_ISSUE.list" params={by} more={`/stock-out?projectId=${id}`} user={user} t={t} />
      <Related list="STOCK_RESERVATION" title="doc.STOCK_RESERVATION.list" params={by} more={`/reservations?projectId=${id}`} user={user} t={t} />
      {books && <Related list="EXPENSE" title="doc.EXPENSE.list" params={by} more={`/accounting/expenses?projectId=${id}`} user={user} t={t} />}
    </RecordPage>
  );
}
