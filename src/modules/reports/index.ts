import "server-only";
import type Decimal from "decimal.js";
import { D, sum, ZERO } from "@/lib/calculations";
import { AppError } from "@/lib/errors";
import { can, type Permission, type SessionUser } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import type { T } from "@/lib/translate";
import { addDays, formatDate, isIsoDate, isoDate, toDate, today } from "@/lib/utils";
import { isUuid } from "@/lib/validations";
import { ACC } from "@/services/accounting.service";
import type { Cell, Column, ColumnType, ListParams } from "@/types/list";
import type { LookupKey } from "@/types/defs";

export type ReportRow = { cells: Record<string, Cell>; href?: string; strong?: boolean };
export type ReportSection = { title?: string; rows: ReportRow[]; total?: Record<string, Cell> };
export type ReportResult = { key: string; title: string; period: string; columns: Column[]; sections: ReportSection[]; note?: string };
type Ctx = { t: T; user: SessionUser; from: Date; to: Date; p: ListParams };
type Output = { columns: [string, ColumnType, string?][]; sections: ReportSection[]; note?: string };
export type ReportDef = { group: "stock" | "project" | "money" | "statement"; permission: Permission; dates: "range" | "asOf"; params?: { name: string; lookup: LookupKey; required?: boolean }[]; run: (c: Ctx) => Promise<Output> };

const n = (v: Decimal.Value | null | undefined) => D(v).toNumber();
const totalOf = (rows: ReportRow[], label: string, labelKey: string, ...keys: string[]) => ({ [labelKey]: label, ...Object.fromEntries(keys.map((k) => [k, sum(rows.map((r) => Number(r.cells[k] ?? 0))).toNumber()])) });
const POSTED = { status: { in: ["POSTED", "REVERSED"] as ("POSTED" | "REVERSED")[] } };

type Movement = { id: string; code: string; nameKh: string; nameEn: string; type: string; before: Decimal; debit: Decimal; credit: Decimal };
/** Every account with what it held before the period and what moved during it. Debit is positive. */
async function movements(from: Date, to: Date, projectId?: string): Promise<Movement[]> {
  const rows = await prisma.$queryRaw<{ id: string; code: string; kh: string; en: string; type: string; before: Decimal | null; debit: Decimal | null; credit: Decimal | null }[]>`
    SELECT a.id::text, a.account_code AS code, a.account_name_kh AS kh, a.account_name_en AS en, a.account_type::text AS type,
      SUM(l.base_debit - l.base_credit) FILTER (WHERE e.entry_date < ${from}::date) AS before,
      SUM(l.base_debit) FILTER (WHERE e.entry_date >= ${from}::date) AS debit, SUM(l.base_credit) FILTER (WHERE e.entry_date >= ${from}::date) AS credit
    FROM accounts a JOIN journal_lines l ON l.account_id = a.id JOIN journal_entries e ON e.id = l.journal_entry_id
    WHERE e.status IN ('POSTED','REVERSED') AND e.entry_date <= ${to}::date AND (${projectId ?? null}::uuid IS NULL OR l.project_id = ${projectId ?? null}::uuid)
    GROUP BY a.id ORDER BY a.account_code`;
  return rows.map((r) => ({ id: r.id, code: r.code, nameKh: r.kh, nameEn: r.en, type: r.type, before: D(r.before), debit: D(r.debit), credit: D(r.credit) }));
}
const accountRow = (c: Ctx, m: Movement, amount: Decimal): ReportRow => ({ href: `/reports/generalLedger?accountId=${m.id}`, cells: { code: m.code, account: c.t.nameOf(m), amount: amount.toNumber() } });

const uuid = (v?: string) => (isUuid(v) ? v : undefined);

export const REPORTS: Record<string, ReportDef> = {
  stockSummary: {
    group: "stock", permission: "reports.view", dates: "range", params: [{ name: "categoryId", lookup: "materialCategory" }],
    async run(c) {
      const rows = await prisma.$queryRaw<{ id: string; code: string; kh: string; en: string; unit: string; opening: Decimal; ins: Decimal; outs: Decimal; adj: Decimal }[]>`
        SELECT m.id::text, m.code, m.name_kh AS kh, m.name_en AS en, u.symbol AS unit,
          COALESCE(SUM(s.quantity_in - s.quantity_out) FILTER (WHERE s.movement_date < ${c.from}::date), 0) AS opening,
          COALESCE(SUM(s.quantity_in) FILTER (WHERE s.movement_date >= ${c.from}::date AND s.movement_type NOT IN ('ADJUSTMENT','COUNT')), 0) AS ins,
          COALESCE(SUM(s.quantity_out) FILTER (WHERE s.movement_date >= ${c.from}::date AND s.movement_type NOT IN ('ADJUSTMENT','COUNT')), 0) AS outs,
          COALESCE(SUM(s.quantity_in - s.quantity_out) FILTER (WHERE s.movement_date >= ${c.from}::date AND s.movement_type IN ('ADJUSTMENT','COUNT')), 0) AS adj
        FROM materials m JOIN units u ON u.id = m.unit_id LEFT JOIN stock_movements s ON s.material_id = m.id AND s.movement_date <= ${c.to}::date
        WHERE (${uuid(c.p.categoryId) ?? null}::uuid IS NULL OR m.category_id = ${uuid(c.p.categoryId) ?? null}::uuid)
        GROUP BY m.id, u.symbol ORDER BY m.code`;
      return {
        columns: [["code", "code"], ["name", "text"], ["unitId", "text"], ["openingQty", "number"], ["quantityIn", "number"], ["quantityOut", "number"], ["adjusted", "number"], ["closingQty", "number"]],
        sections: [{ rows: rows.map((r) => ({ href: `/materials/${r.id}`, cells: { code: r.code, name: c.t.nameOf({ nameKh: r.kh, nameEn: r.en }), unitId: r.unit, openingQty: n(r.opening), quantityIn: n(r.ins), quantityOut: n(r.outs), adjusted: n(r.adj), closingQty: D(r.opening).plus(r.ins).minus(r.outs).plus(r.adj).toNumber() } })) }],
      };
    },
  },
  inventoryValuation: {
    group: "stock", permission: "reports.finance", dates: "asOf",
    async run(c) {
      const rows = await prisma.$queryRaw<{ id: string; code: string; kh: string; en: string; ckh: string; cen: string; unit: string; qty: Decimal; value: Decimal }[]>`
        SELECT m.id::text, m.code, m.name_kh AS kh, m.name_en AS en, g.name_kh AS ckh, g.name_en AS cen, u.symbol AS unit, SUM(s.quantity_in - s.quantity_out) AS qty,
          SUM(CASE WHEN s.quantity_in > 0 THEN s.total_cost ELSE -s.total_cost END) AS value
        FROM stock_movements s JOIN materials m ON m.id = s.material_id JOIN units u ON u.id = m.unit_id JOIN categories g ON g.id = m.category_id
        WHERE s.movement_date <= ${c.to}::date GROUP BY m.id, u.symbol, g.name_kh, g.name_en HAVING SUM(s.quantity_in - s.quantity_out) <> 0 ORDER BY g.name_en, m.code`;
      const groups = [...new Set(rows.map((r) => r.cen))];
      const sections: ReportSection[] = groups.map((g) => {
        const of = rows.filter((r) => r.cen === g);
        const list = of.map((r) => ({ href: `/materials/${r.id}`, cells: { code: r.code, name: c.t.nameOf({ nameKh: r.kh, nameEn: r.en }), quantity: n(r.qty), unitId: r.unit, averageCost: D(r.value).div(r.qty).toDecimalPlaces(4).toNumber(), stockValue: n(r.value) } }));
        return { title: c.t.nameOf({ nameKh: of[0].ckh, nameEn: of[0].cen }), rows: list, total: totalOf(list, c.t("total"), "name", "stockValue") };
      });
      return { columns: [["code", "code"], ["name", "text"], ["quantity", "number"], ["unitId", "text"], ["averageCost", "money"], ["stockValue", "money"]], sections: [...sections, grand(c, sections, "name", "stockValue")] };
    },
  },
  stockOut: {
    group: "stock", permission: "reports.view", dates: "range", params: [{ name: "projectId", lookup: "project" }, { name: "materialId", lookup: "material" }],
    async run(c) {
      const rows = await prisma.stockMovement.findMany({ where: { movementType: { in: ["ISSUE", "SALE"] }, movementDate: { gte: c.from, lte: c.to }, projectId: uuid(c.p.projectId), materialId: uuid(c.p.materialId) }, include: { material: { include: { unit: true } }, project: true }, orderBy: [{ movementDate: "asc" }, { movementNo: "asc" }] });
      const list = rows.map((r) => ({ cells: { docDate: isoDate(r.movementDate), docNo: r.referenceNo, code: r.material.code, name: c.t.nameOf(r.material), quantity: n(r.quantityOut), unitId: r.material.unit.symbol, projectId: c.t.nameOf(r.project), ...(can(c.user, "cost.view") && { totalCost: n(r.totalCost) }) } }));
      const cost = can(c.user, "cost.view");
      return { columns: [["docDate", "date"], ["docNo", "code"], ["code", "code"], ["name", "text"], ["quantity", "number"], ["unitId", "text"], ["projectId", "text"], ...(cost ? [["totalCost", "money"] as [string, ColumnType]] : [])], sections: [{ rows: list, total: cost ? totalOf(list, c.t("total"), "name", "totalCost") : undefined }] };
    },
  },
  purchases: {
    group: "stock", permission: "purchase.view", dates: "range", params: [{ name: "supplierId", lookup: "supplier" }],
    async run(c) {
      const rows = await prisma.goodsReceipt.findMany({ where: { status: "APPROVED", docDate: { gte: c.from, lte: c.to }, supplierId: uuid(c.p.supplierId) }, include: { supplier: true, invoices: true }, orderBy: { docDate: "asc" } });
      const list = rows.map((r) => ({ href: `/stock-in/${r.id}`, cells: { docDate: isoDate(r.docDate), docNo: r.docNo, supplierId: r.supplier.name, invoiceNo: r.invoices[0]?.invoiceNo ?? null, total: n(r.invoices[0]?.total), paidAmount: n(r.invoices[0]?.paidAmount), balance: n(r.invoices[0]?.balance) } }));
      return { columns: [["docDate", "date"], ["docNo", "code"], ["supplierId", "text"], ["invoiceNo", "code"], ["total", "money"], ["paidAmount", "money"], ["balance", "money"]], sections: [{ rows: list, total: totalOf(list, c.t("total"), "supplierId", "total", "paidAmount", "balance") }] };
    },
  },
  equipmentStatus: {
    group: "stock", permission: "reports.view", dates: "asOf",
    async run(c) {
      const rows = await prisma.equipment.findMany({ include: { currentProject: true, assignments: { where: { status: "ACTIVE" } } }, orderBy: { code: "asc" } });
      const states = ["AVAILABLE", "RESERVED", "IN_USE", "UNDER_REPAIR", "DAMAGED", "LOST", "RETIRED"];
      return {
        columns: [["code", "code"], ["name", "text"], ["serialNumber", "text"], ["currentHolder", "text"], ["projectId", "text"], ["expectedReturnDate", "date"]],
        sections: states.map((s) => ({ title: c.t(`status.${s}`), rows: rows.filter((e) => e.status === s).map((e) => ({ href: `/equipment/${e.id}`, cells: { code: e.code, name: c.t.nameOf(e), serialNumber: e.serialNumber, currentHolder: e.currentHolder, projectId: c.t.nameOf(e.currentProject), expectedReturnDate: e.assignments[0]?.expectedReturnDate ? isoDate(e.assignments[0].expectedReturnDate) : null } })) })).filter((s) => s.rows.length).map((s) => ({ ...s, title: `${s.title} (${s.rows.length})` })),
      };
    },
  },
  maintenanceCost: {
    group: "stock", permission: "reports.view", dates: "range",
    async run(c) {
      const rows = await prisma.equipmentMaintenance.findMany({ where: { status: "APPROVED", repairEnd: { gte: c.from, lte: c.to } }, include: { equipment: true, project: true }, orderBy: { repairEnd: "asc" } });
      const list = rows.map((r) => ({ href: `/maintenance/${r.id}`, cells: { docNo: r.docNo, repairEnd: isoDate(r.repairEnd!), equipmentCode: r.equipment.code, name: c.t.nameOf(r.equipment), problem: r.problem, projectId: c.t.nameOf(r.project), laborCost: n(r.laborCost), partsCost: n(r.partsCost), repairCost: n(r.repairCost) } }));
      return { columns: [["repairEnd", "date"], ["docNo", "code"], ["equipmentCode", "code"], ["name", "text"], ["problem", "text"], ["projectId", "text"], ["laborCost", "money"], ["partsCost", "money"], ["repairCost", "money"]], sections: [{ rows: list, total: totalOf(list, c.t("total"), "name", "laborCost", "partsCost", "repairCost") }] };
    },
  },

  projectCost: {
    group: "project", permission: "reports.finance", dates: "range", params: [{ name: "projectId", lookup: "project" }],
    async run(c) {
      const projects = await prisma.project.findMany({ where: { id: uuid(c.p.projectId) }, include: { usage: { where: { usageDate: { gte: c.from, lte: c.to } } }, expenses: { where: { expenseDate: { gte: c.from, lte: c.to } } }, budgets: true }, orderBy: { code: "asc" } });
      const list = projects.map((p) => {
        const material = sum(p.usage.map((u) => u.totalCost));
        const maintenance = sum(p.expenses.filter((e) => e.expenseType === "MAINTENANCE").map((e) => e.amount));
        const expense = sum(p.expenses.filter((e) => e.expenseType === "EXPENSE").map((e) => e.amount));
        const total = material.plus(maintenance).plus(expense);
        const budget = sum(p.budgets.map((b) => b.budgetAmount));
        return { href: `/projects/${p.id}`, cells: { code: p.code, name: c.t.nameOf(p), materialCost: n(material), maintenanceCost: n(maintenance), expenseCost: n(expense), projectCost: n(total), budgetAmount: n(budget), budgetLeft: n(budget.minus(total)) } };
      });
      return { columns: [["code", "code"], ["name", "text"], ["materialCost", "money"], ["maintenanceCost", "money"], ["expenseCost", "money"], ["projectCost", "money"], ["budgetAmount", "money"], ["budgetLeft", "money"]], sections: [{ rows: list, total: totalOf(list, c.t("total"), "name", "materialCost", "maintenanceCost", "expenseCost", "projectCost", "budgetAmount", "budgetLeft") }] };
    },
  },
  projectMaterials: {
    group: "project", permission: "reports.view", dates: "range", params: [{ name: "projectId", lookup: "project" }],
    async run(c) {
      const rows = await prisma.projectMaterialUsage.findMany({ where: { usageDate: { gte: c.from, lte: c.to }, projectId: uuid(c.p.projectId) }, include: { project: true, material: { include: { unit: true } } } });
      const cost = can(c.user, "cost.view");
      const sections = [...new Set(rows.map((r) => r.projectId))].map((id): ReportSection => {
        const of = rows.filter((r) => r.projectId === id);
        const list = [...new Set(of.map((r) => r.materialId))].map((m) => {
          const lines = of.filter((r) => r.materialId === m);
          return { cells: { code: lines[0].material.code, name: c.t.nameOf(lines[0].material), quantity: n(sum(lines.map((l) => l.quantity))), unitId: lines[0].material.unit.symbol, ...(cost && { totalCost: n(sum(lines.map((l) => l.totalCost))) }) } };
        }).sort((a, b) => a.cells.code.localeCompare(b.cells.code));
        return { title: `${of[0].project.code} ${c.t.nameOf(of[0].project)}`, rows: list, total: cost ? totalOf(list, c.t("total"), "name", "totalCost") : undefined };
      });
      return { columns: [["code", "code"], ["name", "text"], ["quantity", "number"], ["unitId", "text"], ...(cost ? [["totalCost", "money"] as [string, ColumnType]] : [])], sections };
    },
  },
  projectEquipment: {
    group: "project", permission: "reports.view", dates: "range", params: [{ name: "projectId", lookup: "project" }],
    async run(c) {
      const rows = await prisma.equipmentAssignment.findMany({ where: { issueDate: { gte: c.from, lte: c.to }, projectId: uuid(c.p.projectId), status: { not: "CANCELLED" } }, include: { project: true, equipment: true }, orderBy: { issueDate: "asc" } });
      return {
        columns: [["code", "code"], ["name", "text"], ["issuedTo", "text"], ["issueDate", "date"], ["expectedReturnDate", "date"], ["actualReturnDate", "date"]],
        sections: [...new Set(rows.map((r) => r.projectId))].map((id) => ({
          title: c.t.nameOf(rows.find((r) => r.projectId === id)!.project) || c.t("noProject"),
          rows: rows.filter((r) => r.projectId === id).map((r) => ({ href: `/equipment/${r.equipmentId}`, cells: { code: r.equipment.code, name: c.t.nameOf(r.equipment), issuedTo: r.issuedTo, issueDate: isoDate(r.issueDate), expectedReturnDate: r.expectedReturnDate && isoDate(r.expectedReturnDate), actualReturnDate: r.actualReturnDate && isoDate(r.actualReturnDate) } })),
        })),
      };
    },
  },

  sales: {
    group: "money", permission: "sale.create", dates: "range", params: [{ name: "customerId", lookup: "customer" }],
    async run(c) {
      const rows = await prisma.customerReceivable.findMany({ where: { status: "APPROVED", docDate: { gte: c.from, lte: c.to }, customerId: uuid(c.p.customerId) }, include: { items: true }, orderBy: { docDate: "asc" } });
      const cost = can(c.user, "reports.finance");
      const list = rows.map((r) => {
        const net = D(r.subtotal).minus(r.discount);
        const goods = sum(r.items.map((i) => D(i.unitCost).times(i.quantity).toDecimalPlaces(2)));
        return { href: `/sales/invoices/${r.id}`, cells: { docDate: isoDate(r.docDate), docNo: r.docNo, customerName: r.customerName, total: n(r.total), paid: n(r.paid), balance: n(r.balance), ...(cost && { costOfSales: n(goods), profit: n(net.minus(goods)) }) } };
      });
      const extra: [string, ColumnType][] = cost ? [["costOfSales", "money"], ["profit", "money"]] : [];
      return { columns: [["docDate", "date"], ["docNo", "code"], ["customerName", "text"], ["total", "money"], ["paid", "money"], ["balance", "money"], ...extra], sections: [{ rows: list, total: totalOf(list, c.t("total"), "customerName", "total", "paid", "balance", ...extra.map((e) => e[0])) }] };
    },
  },
  expenses: {
    group: "money", permission: "reports.finance", dates: "range", params: [{ name: "projectId", lookup: "project" }],
    async run(c) {
      const rows = await prisma.expense.findMany({ where: { status: "APPROVED", docDate: { gte: c.from, lte: c.to }, projectId: uuid(c.p.projectId) }, include: { category: true, project: true }, orderBy: { docDate: "asc" } });
      const sections = [...new Set(rows.map((r) => r.categoryId))].map((id) => {
        const of = rows.filter((r) => r.categoryId === id);
        const list = of.map((r) => ({ href: `/accounting/expenses/${r.id}`, cells: { docDate: isoDate(r.docDate), docNo: r.docNo, description: r.description, projectId: c.t.nameOf(r.project), baseAmount: n(r.baseAmount) } }));
        return { title: c.t.nameOf(of[0].category), rows: list, total: totalOf(list, c.t("total"), "description", "baseAmount") };
      });
      return { columns: [["docDate", "date"], ["docNo", "code"], ["description", "text"], ["projectId", "text"], ["baseAmount", "money"]], sections: [...sections, grand(c, sections, "description", "baseAmount")] };
    },
  },
  payables: { group: "money", permission: "reports.finance", dates: "asOf", run: (c) => aging(c, "payable") },
  receivables: { group: "money", permission: "reports.finance", dates: "asOf", run: (c) => aging(c, "receivable") },
  paymentHistory: {
    group: "money", permission: "reports.finance", dates: "range", params: [{ name: "supplierId", lookup: "supplier" }],
    async run(c) {
      const rows = await prisma.supplierPayment.findMany({ where: { status: "APPROVED", docDate: { gte: c.from, lte: c.to }, ...(uuid(c.p.supplierId) && { supplierInvoice: { supplierId: c.p.supplierId } }) }, include: { supplierInvoice: { include: { supplier: true } }, cashAccount: true }, orderBy: { docDate: "asc" } });
      const list = rows.map((r) => ({ href: `/purchases/payments/${r.id}`, cells: { docDate: isoDate(r.docDate), docNo: r.docNo, supplierId: r.supplierInvoice.supplier.name, invoiceNo: r.supplierInvoice.invoiceNo, paymentMethod: c.t(`paymentMethod.${r.paymentMethod}`), cashAccountId: r.cashAccount.name, baseAmount: n(r.baseAmount) } }));
      return { columns: [["docDate", "date"], ["docNo", "code"], ["supplierId", "text"], ["invoiceNo", "code"], ["paymentMethod", "text"], ["cashAccountId", "text"], ["baseAmount", "money"]], sections: [{ rows: list, total: totalOf(list, c.t("total"), "supplierId", "baseAmount") }] };
    },
  },
  depreciation: {
    group: "money", permission: "reports.finance", dates: "range",
    async run(c) {
      const rows = await prisma.depreciationRecord.findMany({ where: { period: { endDate: { gte: c.from, lte: c.to } } }, include: { period: true, fixedAsset: true }, orderBy: [{ period: { startDate: "asc" } }, { fixedAsset: { assetCode: "asc" } }] });
      const sections = [...new Set(rows.map((r) => r.period.periodName))].map((p) => {
        const list = rows.filter((r) => r.period.periodName === p).map((r) => ({ cells: { assetCode: r.fixedAsset.assetCode, assetName: r.fixedAsset.assetName, acquisitionCost: n(r.fixedAsset.acquisitionCost), depreciationAmount: n(r.depreciationAmount), accumulatedDepreciation: n(r.accumulatedDepreciation) } }));
        return { title: p, rows: list, total: totalOf(list, c.t("total"), "assetName", "depreciationAmount") };
      });
      return { columns: [["assetCode", "code"], ["assetName", "text"], ["acquisitionCost", "money"], ["depreciationAmount", "money"], ["accumulatedDepreciation", "money"]], sections: [...sections, grand(c, sections, "assetName", "depreciationAmount")] };
    },
  },
  fixedAssets: {
    group: "money", permission: "reports.finance", dates: "asOf",
    async run(c) {
      const rows = await prisma.fixedAsset.findMany({ where: { assetStatus: { not: "DISPOSED" }, acquisitionDate: { lte: c.to } }, include: { equipment: true, records: { where: { period: { endDate: { lte: c.to } } } } }, orderBy: { assetCode: "asc" } });
      const list = rows.map((a) => {
        const acc = sum(a.records.map((r) => r.depreciationAmount));
        return { href: `/equipment/${a.equipmentId}`, cells: { assetCode: a.assetCode, assetName: c.t.nameOf(a.equipment) || a.assetName, acquisitionDate: isoDate(a.acquisitionDate), acquisitionCost: n(a.acquisitionCost), accumulatedDepreciation: n(acc), bookValue: n(D(a.acquisitionCost).minus(acc)) } };
      });
      return { columns: [["assetCode", "code"], ["assetName", "text"], ["acquisitionDate", "date"], ["acquisitionCost", "money"], ["accumulatedDepreciation", "money"], ["bookValue", "money"]], sections: [{ rows: list, total: totalOf(list, c.t("total"), "assetName", "acquisitionCost", "accumulatedDepreciation", "bookValue") }] };
    },
  },

  trialBalance: {
    group: "statement", permission: "reports.finance", dates: "asOf",
    async run(c) {
      const list = (await movements(toDate("1900-01-01"), c.to)).map((m) => {
        const net = m.debit.minus(m.credit);
        return { href: `/reports/generalLedger?accountId=${m.id}`, cells: { code: m.code, account: c.t.nameOf(m), debit: net.gt(0) ? n(net) : null, credit: net.lt(0) ? n(net.neg()) : null } };
      }).filter((r) => r.cells.debit || r.cells.credit);
      return { columns: [["code", "code"], ["account", "text"], ["debit", "money"], ["credit", "money"]], sections: [{ rows: list, total: totalOf(list, c.t("total"), "account", "debit", "credit") }] };
    },
  },
  generalLedger: {
    group: "statement", permission: "reports.finance", dates: "range", params: [{ name: "accountId", lookup: "account" }],
    async run(c) {
      const accounts = (await movements(c.from, c.to)).filter((m) => !uuid(c.p.accountId) || m.id === c.p.accountId);
      const lines = await prisma.journalLine.findMany({ where: { accountId: uuid(c.p.accountId), parent: { ...POSTED, docDate: { gte: c.from, lte: c.to } } }, include: { parent: true }, orderBy: [{ parent: { docDate: "asc" } }, { parent: { docNo: "asc" } }], take: 5000 });
      return {
        columns: [["docDate", "date"], ["docNo", "code"], ["description", "text"], ["debit", "money"], ["credit", "money"], ["balance", "money"]],
        note: lines.length === 5000 ? c.t("report.cut", { count: 5000 }) : undefined,
        sections: accounts.map((a) => {
          let running = a.before;
          const rows: ReportRow[] = [{ strong: true, cells: { docDate: null, docNo: null, description: c.t("report.broughtForward"), debit: null, credit: null, balance: n(running) } }];
          for (const l of lines.filter((x) => x.accountId === a.id)) {
            running = running.plus(l.baseDebit).minus(l.baseCredit);
            rows.push({ href: `/accounting/journals/${l.parentId}`, cells: { docDate: isoDate(l.parent.docDate), docNo: l.parent.docNo, description: l.description || l.parent.description, debit: n(l.baseDebit) || null, credit: n(l.baseCredit) || null, balance: n(running) } });
          }
          return { title: `${a.code} ${c.t.nameOf(a)}`, rows, total: { description: c.t("total"), debit: n(a.debit), credit: n(a.credit), balance: n(a.before.plus(a.debit).minus(a.credit)) } };
        }),
      };
    },
  },
  journal: {
    group: "statement", permission: "reports.finance", dates: "range",
    async run(c) {
      const rows = await prisma.journalEntry.findMany({ where: { ...POSTED, docDate: { gte: c.from, lte: c.to } }, include: { items: { include: { account: true } } }, orderBy: [{ docDate: "asc" }, { docNo: "asc" }], take: 2000 });
      return {
        columns: [["code", "code"], ["account", "text"], ["debit", "money"], ["credit", "money"]], note: rows.length === 2000 ? c.t("report.cut", { count: 2000 }) : undefined,
        sections: rows.map((e) => {
          const list = [...e.items].sort((a, b) => D(b.baseDebit).cmp(a.baseDebit)).map((l) => ({ href: `/accounting/journals/${e.id}`, cells: { code: l.account.code, account: c.t.nameOf(l.account), debit: n(l.baseDebit) || null, credit: n(l.baseCredit) || null } }));
          return { title: `${formatDate(e.docDate)} · ${e.docNo} · ${e.description}`, rows: list, total: totalOf(list, c.t("total"), "account", "debit", "credit") };
        }),
      };
    },
  },
  profitLoss: {
    group: "statement", permission: "reports.finance", dates: "range", params: [{ name: "projectId", lookup: "project" }],
    async run(c) {
      const all = await movements(c.from, c.to, uuid(c.p.projectId));
      const income = all.filter((m) => m.type === "INCOME").map((m) => accountRow(c, m, m.credit.minus(m.debit)));
      const direct = all.filter((m) => m.code === ACC.COST_OF_SALES).map((m) => accountRow(c, m, m.debit.minus(m.credit)));
      const expense = all.filter((m) => m.type === "EXPENSE" && m.code !== ACC.COST_OF_SALES).map((m) => accountRow(c, m, m.debit.minus(m.credit)));
      const add = (r: ReportRow[]) => sum(r.map((x) => Number(x.cells.amount)));
      return {
        columns: [["code", "code"], ["account", "text"], ["amount", "money"]],
        sections: [
          { title: c.t("accountType.INCOME"), rows: income, total: totalOf(income, c.t("report.totalIncome"), "account", "amount") },
          { title: c.t("report.costOfSales"), rows: direct, total: { account: c.t("report.grossProfit"), amount: n(add(income).minus(add(direct))) } },
          { title: c.t("accountType.EXPENSE"), rows: expense, total: totalOf(expense, c.t("report.totalExpense"), "account", "amount") },
          { rows: [], total: { account: c.t("report.netProfit"), amount: n(add(income).minus(add(direct)).minus(add(expense))) } },
        ],
      };
    },
  },
  balanceSheet: {
    group: "statement", permission: "reports.finance", dates: "asOf",
    async run(c) {
      const all = await movements(toDate("1900-01-01"), c.to);
      const of = (type: string, sign: 1 | -1) => all.filter((m) => m.type === type).map((m) => accountRow(c, m, m.debit.minus(m.credit).times(sign))).filter((r) => r.cells.amount !== 0);
      const [assets, debts, equity] = [of("ASSET", 1), of("LIABILITY", -1), of("EQUITY", -1)];
      const profit = sum(all.filter((m) => m.type === "INCOME" || m.type === "EXPENSE").map((m) => m.credit.minus(m.debit)));
      equity.push({ href: undefined, cells: { code: "", account: c.t("report.accumulatedProfit"), amount: n(profit) } });
      const right = sum([...debts, ...equity].map((r) => Number(r.cells.amount)));
      return {
        columns: [["code", "code"], ["account", "text"], ["amount", "money"]],
        sections: [
          { title: c.t("accountType.ASSET"), rows: assets, total: totalOf(assets, c.t("report.totalAssets"), "account", "amount") },
          { title: c.t("accountType.LIABILITY"), rows: debts, total: totalOf(debts, c.t("report.totalLiabilities"), "account", "amount") },
          { title: c.t("accountType.EQUITY"), rows: equity, total: totalOf(equity, c.t("report.totalEquity"), "account", "amount") },
          { rows: [], total: { account: c.t("report.liabilitiesAndEquity"), amount: n(right) } },
        ],
      };
    },
  },
  cashFlow: {
    group: "statement", permission: "reports.finance", dates: "range",
    async run(c) {
      const cash = (await prisma.cashBankAccount.findMany()).map((a) => a.accountId);
      const entries = await prisma.journalEntry.findMany({ where: { ...POSTED, docDate: { lte: c.to }, items: { some: { accountId: { in: cash } } } }, include: { items: { include: { account: true } } } });
      let opening = ZERO;
      const groups: Record<string, Map<string, Decimal>> = { operating: new Map(), investing: new Map(), financing: new Map() };
      for (const e of entries) {
        const change = sum(e.items.filter((l) => cash.includes(l.accountId)).map((l) => D(l.baseDebit).minus(l.baseCredit)));
        if (e.docDate < c.from) {
          opening = opening.plus(change);
          continue;
        }
        // The other side of the entry says what the money was for, shared out when there are several.
        for (const l of e.items.filter((x) => !cash.includes(x.accountId))) {
          const amount = D(l.baseCredit).minus(l.baseDebit);
          const g = l.account.code === ACC.EQUIPMENT || l.account.code === ACC.ACC_DEPRECIATION || e.referenceType === "ASSET_DISPOSAL" ? "investing" : l.account.accountType === "EQUITY" || (l.account.accountType === "LIABILITY" && ![ACC.PAYABLE, ACC.TAX].includes(l.account.code as "2100")) ? "financing" : "operating";
          const label = g === "investing" ? c.t("report.assetsBoughtSold") : `${l.account.code} ${c.t.nameOf(l.account)}`;
          groups[g].set(label, (groups[g].get(label) ?? ZERO).plus(amount));
        }
      }
      const sections: ReportSection[] = Object.entries(groups).map(([g, m]) => {
        const rows = [...m].filter(([, v]) => !v.isZero()).map(([account, v]) => ({ cells: { account, amount: n(v) } }));
        return { title: c.t(`report.${g}`), rows, total: totalOf(rows, c.t("total"), "account", "amount") };
      });
      const net = sum(sections.map((s) => Number(s.total!.amount)));
      return { columns: [["account", "text", "f.description"], ["amount", "money"]], sections: [...sections, { title: c.t("report.cash"), rows: [{ cells: { account: c.t("report.cashOpening"), amount: n(opening) } }, { cells: { account: c.t("report.cashChange"), amount: n(net) } }], total: { account: c.t("report.cashClosing"), amount: n(opening.plus(net)) } }] };
    },
  },
};

function grand(c: Ctx, sections: ReportSection[], label: string, ...keys: string[]): ReportSection {
  return { rows: [], total: { [label]: c.t("grandTotal"), ...Object.fromEntries(keys.map((k) => [k, sum(sections.map((s) => Number(s.total?.[k] ?? 0))).toNumber()])) } };
}

async function aging(c: Ctx, side: "payable" | "receivable"): Promise<Output> {
  const base =
    side === "payable"
      ? (await prisma.supplierInvoice.findMany({ where: { balance: { gt: 0 }, invoiceDate: { lte: c.to } }, include: { supplier: true }, orderBy: { invoiceDate: "asc" } })).map((i) => ({ party: i.supplier.name, no: i.invoiceNo, date: i.invoiceDate, due: i.dueDate, total: i.total, paid: i.paidAmount, balance: i.balance, href: `/suppliers/${i.supplierId}` }))
      : (await prisma.customerReceivable.findMany({ where: { status: "APPROVED", balance: { gt: 0 }, docDate: { lte: c.to } }, orderBy: { docDate: "asc" } })).map((i) => ({ party: i.customerName, no: i.docNo, date: i.docDate, due: i.dueDate, total: i.total, paid: i.paid, balance: i.balance, href: `/sales/invoices/${i.id}` }));
  const sections = [...new Set(base.map((b) => b.party))].sort().map((party) => {
    const rows = base.filter((b) => b.party === party).map((b) => ({ href: b.href, cells: { invoiceNo: b.no, invoiceDate: isoDate(b.date), dueDate: b.due && isoDate(b.due), daysLate: b.due ? Math.max(0, Math.round((c.to.getTime() - b.due.getTime()) / 86_400_000)) || null : null, total: n(b.total), paid: n(b.paid), balance: n(b.balance) } }));
    return { title: party, rows, total: totalOf(rows, c.t("total"), "invoiceNo", "total", "paid", "balance") };
  });
  return { columns: [["invoiceNo", "code"], ["invoiceDate", "date"], ["dueDate", "date"], ["daysLate", "number"], ["total", "money"], ["paid", "money"], ["balance", "money"]], sections: [...sections, grand(c, sections, "invoiceNo", "total", "paid", "balance")], note: c.t("report.balancesToday") };
}

export function reportDates(def: ReportDef, p: ListParams) {
  const to = isIsoDate(p.to) ? p.to : today();
  const from = def.dates === "asOf" ? to : isIsoDate(p.from) && p.from <= to ? p.from : `${to.slice(0, 7)}-01`;
  return { from, to };
}

export async function runReport(key: string, p: ListParams, user: SessionUser, t: T): Promise<ReportResult> {
  const def = Object.hasOwn(REPORTS, key) ? REPORTS[key] : null;
  if (!def) throw new AppError("NOT_FOUND");
  if (!can(user, "reports.view") || !can(user, def.permission)) throw new AppError("FORBIDDEN");
  const { from, to } = reportDates(def, p);
  const out = await def.run({ t, user, from: toDate(from), to: toDate(to), p });
  return {
    key, title: t(`report.${key}`), period: def.dates === "asOf" ? t("report.asOf", { date: formatDate(to) }) : t("report.period", { from: formatDate(from), to: formatDate(to) }),
    columns: out.columns.map(([k, type, label]) => ({ key: k, type, label: t(label ?? `f.${k}`) })), sections: out.sections, note: out.note,
  };
}
export { addDays };
