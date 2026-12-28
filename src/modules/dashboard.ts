import "server-only";
import { D } from "@/lib/calculations";
import { can, type SessionUser } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import type { T } from "@/lib/translate";
import { today, toDate } from "@/lib/utils";

export type Point = { label: string; value: number };
export type Pair = { label: string; in: number; out: number };
type Sum = { month: string; v: unknown };
type Named = { kh: string; en: string; v: unknown };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** The last twelve months as 2026-12, oldest first. */
function lastMonths(count = 12) {
  const [y, m] = today().split("-").map(Number);
  return Array.from({ length: count }, (_, i) => new Date(Date.UTC(y, m - count + i, 1)).toISOString().slice(0, 7));
}
const label = (m: string) => `${MONTHS[Number(m.slice(5)) - 1]}-${m.slice(2, 4)}`;
const num = (v: unknown) => Number(D(String(v ?? 0)).toFixed(2));

/** Everything here is counted from approved movements and current records, and only what the user may see is read. */
export async function dashboard(user: SessionUser, t: T) {
  const months = lastMonths();
  const from = toDate(`${months[0]}-01`);
  const month = months.at(-1)!;
  const day = toDate(today());
  const cost = can(user, "cost.view");
  const buy = can(user, "purchase.view");
  const books = can(user, "accounting.view");
  const none = async () => [] as never[];

  const [items, qty, low, status, overdue, pending, moves, purchases, usage, repairs, categories, projects, expenses, due] = await Promise.all([
    prisma.material.count({ where: { status: "ACTIVE" } }),
    prisma.materialBalance.aggregate({ _sum: { quantityOnHand: true, totalValue: true } }),
    prisma.$queryRaw<{ id: string; code: string; kh: string; en: string; left: unknown; min: unknown; unit: string; total: number }[]>`
      SELECT m.id::text, m.code, m.name_kh AS kh, m.name_en AS en, COALESCE(b.quantity_on_hand - b.reserved_quantity, 0) AS left, m.min_stock AS min, u.symbol AS unit, count(*) OVER ()::int AS total
      FROM materials m JOIN units u ON u.id = m.unit_id LEFT JOIN material_balances b ON b.material_id = m.id
      WHERE m.status = 'ACTIVE' AND m.min_stock > 0 AND COALESCE(b.quantity_on_hand - b.reserved_quantity, 0) < m.min_stock ORDER BY COALESCE(b.quantity_on_hand - b.reserved_quantity, 0) / m.min_stock, m.code LIMIT 5`,
    prisma.equipment.groupBy({ by: ["status"], _count: true }),
    prisma.equipmentAssignment.findMany({ where: { status: "ACTIVE", expectedReturnDate: { lt: day } }, include: { equipment: true }, orderBy: { expectedReturnDate: "asc" } }),
    prisma.approvalRequest.count({ where: { status: "PENDING", ...(!can(user, "approval.decide") && { submittedById: user.id }) } }),
    prisma.$queryRaw<{ month: string; i: unknown; o: unknown }[]>`
      SELECT to_char(movement_date, 'YYYY-MM') AS month,
        SUM(CASE WHEN reference_type = 'GOODS_RECEIPT' THEN (CASE WHEN quantity_in > 0 THEN 1 ELSE -1 END) * (CASE WHEN ${cost} THEN total_cost ELSE quantity_in + quantity_out END) ELSE 0 END) AS i,
        SUM(CASE WHEN reference_type IN ('STOCK_ISSUE','CUSTOMER_INVOICE') THEN (CASE WHEN quantity_out > 0 THEN 1 ELSE -1 END) * (CASE WHEN ${cost} THEN total_cost ELSE quantity_in + quantity_out END) ELSE 0 END) AS o
      FROM stock_movements WHERE movement_date >= ${from}::date GROUP BY 1`,
    buy ? prisma.$queryRaw<Sum[]>`SELECT to_char(invoice_date, 'YYYY-MM') AS month, SUM(total) AS v FROM supplier_invoices WHERE status <> 'CANCELLED' AND source_type = 'GOODS_RECEIPT' AND invoice_date >= ${from}::date GROUP BY 1` : none(),
    cost ? prisma.$queryRaw<Sum[]>`
      SELECT to_char(movement_date, 'YYYY-MM') AS month, SUM((CASE WHEN quantity_out > 0 THEN 1 ELSE -1 END) * total_cost) AS v FROM stock_movements WHERE reference_type = 'STOCK_ISSUE' AND movement_date >= ${from}::date GROUP BY 1` : none(),
    books ? prisma.equipmentMaintenance.aggregate({ where: { status: "APPROVED", docDate: { gte: toDate(`${month}-01`) } }, _sum: { repairCost: true } }) : null,
    cost ? prisma.$queryRaw<Named[]>`SELECT c.name_kh AS kh, c.name_en AS en, SUM(b.total_value) AS v FROM material_balances b JOIN materials m ON m.id = b.material_id JOIN categories c ON c.id = m.category_id GROUP BY c.id HAVING SUM(b.total_value) > 0 ORDER BY v DESC` : none(),
    cost ? prisma.$queryRaw<Named[]>`SELECT p.name_kh AS kh, p.name_en AS en, SUM(u.total_cost) AS v FROM project_material_usage u JOIN projects p ON p.id = u.project_id WHERE u.usage_date >= ${from}::date GROUP BY p.id HAVING SUM(u.total_cost) > 0 ORDER BY v DESC` : none(),
    books ? prisma.$queryRaw<Named[]>`SELECT c.name_kh AS kh, c.name_en AS en, SUM(e.base_amount) AS v FROM expenses e JOIN expense_categories c ON c.id = e.category_id WHERE e.status = 'APPROVED' AND e.expense_date >= ${from}::date GROUP BY c.id ORDER BY v DESC` : none(),
    buy ? prisma.supplierInvoice.findMany({ where: { status: { in: ["UNPAID", "PARTIAL"] }, dueDate: { lte: day } }, include: { supplier: true }, orderBy: { dueDate: "asc" } }) : [],
  ]);

  const count = (...s: string[]) => status.filter((x) => s.includes(x.status)).reduce((a, x) => a + x._count, 0);
  const total = status.reduce((a, x) => a + x._count, 0);
  const byMonth = (rows: Sum[]): Point[] => months.map((m) => ({ label: label(m), value: num(rows.find((r) => r.month === m)?.v) }));
  const now = (rows: Sum[]) => num(rows.find((r) => r.month === month)?.v);
  // The largest seven, with the rest together, so the chart stays readable.
  const top = (rows: Named[]): Point[] => {
    const all = rows.map((r) => ({ label: t.nameOf({ nameKh: r.kh, nameEn: r.en }), value: num(r.v) }));
    return all.length > 8 ? [...all.slice(0, 7), { label: t("others"), value: num(all.slice(7).reduce((a, r) => a + r.value, 0)) }] : all;
  };
  const LIST = ["AVAILABLE", "RESERVED", "IN_USE", "UNDER_REPAIR", "DAMAGED", "LOST", "RETIRED"];
  return {
    cost, buy, books,
    kpi: {
      items, quantity: num(qty._sum.quantityOnHand), equipment: total - count("RETIRED"), available: count("AVAILABLE"), inUse: count("IN_USE"), overdue: overdue.length, pending, low: low[0]?.total ?? 0,
      value: num(qty._sum.totalValue), purchases: now(purchases), issues: now(usage), maintenance: num(repairs?._sum.repairCost),
    },
    charts: {
      stock: months.map((m): Pair => { const r = moves.find((x) => x.month === m); return { label: label(m), in: num(r?.i), out: num(r?.o) }; }),
      purchases: byMonth(purchases), usage: byMonth(usage), categories: top(categories), projects: top(projects), expenses: top(expenses),
      status: LIST.map((s) => ({ label: t(`status.${s}`), value: count(s) })),
    },
    alerts: {
      low: low.map((m) => ({ id: m.id, name: `${m.code} ${t.nameOf({ nameKh: m.kh, nameEn: m.en })}`, left: num(m.left), min: num(m.min), unit: m.unit })),
      overdue: overdue.slice(0, 5).map((a) => ({ id: a.equipmentId, name: `${a.equipment.code} ${t.nameOf(a.equipment)}`, who: a.issuedTo, date: a.expectedReturnDate! })),
      due: due.slice(0, 5).map((i) => ({ id: i.id, no: i.invoiceNo, name: i.supplier.name, date: i.dueDate!, balance: num(i.balance) })), dueCount: due.length,
      repair: count("UNDER_REPAIR"), damaged: count("DAMAGED"), lost: count("LOST"),
    },
  };
}
