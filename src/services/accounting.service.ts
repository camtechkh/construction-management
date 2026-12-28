import { randomUUID } from "node:crypto";
import type Decimal from "decimal.js";
import type { Currency, DocType } from "@/generated/prisma/client";
import { D, isBalanced, money, monthlyDepreciation, sum, ZERO, type Num } from "@/lib/calculations";
import { AppError } from "@/lib/errors";
import type { Tx } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { formatDate, isoDate, toDate, today } from "@/lib/utils";
import { audit, type Actor } from "./audit.service";
import { nextNumber } from "./numbering.service";

/** Accounts the system posts to by itself. They cannot be renamed to another code or switched off. */
export const ACC = {
  CASH: "1100", BANK: "1200", RECEIVABLE: "1250", INVENTORY: "1300", EQUIPMENT: "1400", ACC_DEPRECIATION: "1490",
  PAYABLE: "2100", TAX: "2200", OPENING_EQUITY: "3100", SALES: "4100", OTHER_INCOME: "4200",
  PROJECT_MATERIAL: "5000", REPAIR: "5100", TRANSPORT: "5200", GENERAL: "5300", STOCK_DIFFERENCE: "5400", COST_OF_SALES: "5500", DISPOSAL_LOSS: "5600", DEPRECIATION: "6000",
} as const;

/** Finds the accounting month of a date, opening its year when it is new, and refuses closed ones. */
export async function openPeriod(tx: Tx, date: Date) {
  const find = () => tx.accountingPeriod.findFirst({ where: { startDate: { lte: date }, endDate: { gte: date } } });
  let period = await find();
  if (!period) {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(710001)::text`;
    period = await find();
    if (!period) {
      const y = date.getUTCFullYear();
      const year = await tx.fiscalYear.create({ data: { name: String(y), startDate: toDate(`${y}-01-01`), endDate: toDate(`${y}-12-31`) } });
      await tx.accountingPeriod.createMany({
        data: Array.from({ length: 12 }, (_, m) => ({ fiscalYearId: year.id, periodName: `${y}-${String(m + 1).padStart(2, "0")}`, startDate: new Date(Date.UTC(y, m, 1)), endDate: new Date(Date.UTC(y, m + 1, 0)) })),
      });
      period = (await find())!;
    }
  }
  // Taken together with closePeriod(): a month cannot close while something is being posted into it.
  const [locked] = await tx.$queryRaw<{ status: string }[]>`SELECT status::text FROM accounting_periods WHERE id = ${period.id}::uuid FOR SHARE`;
  if (locked.status === "CLOSED") throw new AppError("PERIOD_CLOSED", { period: period.periodName });
  const { booksLockedUntil } = await getSettings(tx);
  if (booksLockedUntil && isoDate(date) <= booksLockedUntil) throw new AppError("BOOKS_LOCKED", { date: formatDate(booksLockedUntil) });
  return period;
}

export type Line = { account?: string; accountId?: string; debit?: Num; credit?: Num; projectId?: string | null; description?: string | null; currency?: Currency; exchangeRate?: Num };
type Posting = { date: Date; description: string; type: DocType; id: string; no?: string | null; lines: Line[]; actor: Actor; reversalOfId?: string };

/** Amounts are in USD. A line paid in riel also keeps the riel amount and the rate used. */
export async function postJournal(tx: Tx, p: Posting) {
  const accounts = await tx.account.findMany({ where: { code: { in: p.lines.flatMap((l) => (l.account ? [l.account] : [])) } } });
  const rows = p.lines
    .map((l) => {
      const accountId = l.accountId ?? accounts.find((a) => a.code === l.account)?.id;
      if (!accountId) throw new AppError("ACCOUNT_MISSING", { code: l.account ?? "" });
      // A negative amount belongs on the other side.
      const net = money(l.debit ?? 0).minus(money(l.credit ?? 0));
      const baseDebit = net.gt(0) ? net : ZERO;
      const baseCredit = net.lt(0) ? net.neg() : ZERO;
      const currency = l.currency ?? "USD";
      const rate = currency === "USD" ? D(1) : D(l.exchangeRate);
      return { accountId, projectId: l.projectId, description: l.description, currency, exchangeRate: rate, baseDebit, baseCredit, debit: money(baseDebit.times(rate)), credit: money(baseCredit.times(rate)) };
    })
    .filter((l) => !l.baseDebit.isZero() || !l.baseCredit.isZero());
  if (!rows.length) return null;
  if (!isBalanced(rows)) throw new AppError("JOURNAL_UNBALANCED");
  const period = await openPeriod(tx, p.date);
  const entry = await tx.journalEntry.create({
    data: {
      docNo: await nextNumber(tx, "JV", p.date), docDate: p.date, description: p.description, referenceType: p.type, referenceId: p.id, referenceNo: p.no, fiscalPeriodId: period.id,
      status: "POSTED", createdById: p.actor.id, approvedById: p.actor.id, approvedAt: new Date(), reversalOfId: p.reversalOfId, items: { create: rows.map(({ accountId, projectId, ...r }) => ({ ...r, account: { connect: { id: accountId } }, ...(projectId && { project: { connect: { id: projectId } } }) })) },
    },
  });
  await recordBankLines(tx, entry, rows, p.type);
  return entry;
}

/** Money accounts keep their own list of movements, taken from the journal and nowhere else. */
export async function recordBankLines(tx: Tx, entry: { id: string; docDate: Date; referenceNo: string | null; docNo: string }, lines: { accountId: string; baseDebit: Num; baseCredit: Num }[], type: string) {
  const cash = await tx.cashBankAccount.findMany({ where: { accountId: { in: lines.map((l) => l.accountId) } } });
  const data = lines.flatMap((l) => {
    const c = cash.find((x) => x.accountId === l.accountId);
    return c ? [{ cashAccountId: c.id, journalEntryId: entry.id, transactionDate: entry.docDate, transactionType: type, amountIn: D(l.baseDebit), amountOut: D(l.baseCredit), referenceNo: entry.referenceNo ?? entry.docNo }] : [];
  });
  if (data.length) await tx.bankTransaction.createMany({ data });
}

/** Undoes a posted journal with a mirror entry dated today. The original stays, marked as reversed. */
export async function reverseJournal(tx: Tx, type: DocType, id: string, actor: Actor, extra: Line[] = []) {
  const entry = await tx.journalEntry.findFirst({ where: { referenceType: type, referenceId: id, reversalOfId: null, status: "POSTED" }, include: { items: true } });
  if (!entry) return null;
  const reversal = await postJournal(tx, {
    date: toDate(today()), description: `Reversal of ${entry.docNo}: ${entry.description}`.slice(0, 300), type, id, no: entry.referenceNo ?? entry.docNo, actor, reversalOfId: entry.id,
    lines: [...entry.items.map((l) => ({ accountId: l.accountId, projectId: l.projectId, description: l.description, currency: l.currency, exchangeRate: l.exchangeRate, debit: l.baseCredit, credit: l.baseDebit })), ...extra],
  });
  await tx.journalEntry.update({ where: { id: entry.id }, data: { status: "REVERSED" } });
  return reversal;
}

export async function cashLedgerAccount(tx: Tx, cashAccountId: string, currency?: string) {
  const c = await tx.cashBankAccount.findUnique({ where: { id: cashAccountId } });
  if (!c || c.status !== "ACTIVE") throw new AppError("BAD_CHOICE", { field: "@f.cashAccountId" }, "cashAccountId");
  if (currency && c.currency !== currency) throw new AppError("CURRENCY_MISMATCH", { account: c.name, currency: c.currency }, "currency");
  return c.accountId;
}

/** Records what the company owes for a document. A bill paid on the spot is kept too, as paid. */
export async function addSupplierInvoice(tx: Tx, v: { supplierId: string; type: DocType; id: string; no: string; invoiceNo?: string | null; date: Date; dueDate?: Date | null; total: Decimal; paid?: boolean; purchaseOrderId?: string | null; receiptId?: string }) {
  await tx.supplierInvoice.create({
    data: {
      supplierId: v.supplierId, sourceType: v.type, sourceId: v.id, sourceNo: v.no, invoiceNo: v.invoiceNo || v.no, invoiceDate: v.date, dueDate: v.dueDate, total: v.total,
      paidAmount: v.paid ? v.total : 0, balance: v.paid ? 0 : v.total, status: v.paid || v.total.isZero() ? "PAID" : "UNPAID", purchaseOrderId: v.purchaseOrderId, receiptId: v.receiptId,
    },
  });
}

export async function cancelSupplierInvoice(tx: Tx, type: DocType, id: string) {
  const inv = await tx.supplierInvoice.findUnique({ where: { sourceType_sourceId: { sourceType: type, sourceId: id } } });
  if (!inv) return;
  if (await tx.supplierPayment.count({ where: { supplierInvoiceId: inv.id, status: { in: ["APPROVED", "PENDING"] } } })) throw new AppError("HAS_PAYMENTS", { no: inv.invoiceNo });
  await tx.supplierInvoice.update({ where: { id: inv.id }, data: { status: "CANCELLED", balance: 0, paidAmount: 0 } });
}

export const payState = (total: Num, paid: Num) => (D(paid).gte(total) ? ("PAID" as const) : D(paid).gt(0) ? ("PARTIAL" as const) : ("UNPAID" as const));

/** Every machine in the asset register is also on account 1400, at the same cost. */
export async function addFixedAsset(tx: Tx, e: { id: string; code: string; nameEn: string }, value: Decimal, date: Date) {
  const s = await getSettings(tx);
  await tx.fixedAsset.create({
    data: { assetCode: `FA-${e.code}`, equipmentId: e.id, assetName: e.nameEn, acquisitionCost: value, acquisitionDate: date, usefulLifeMonths: s.usefulLifeMonths, residualValue: money(value.times(s.residualPercent).div(100)) },
  });
}

/** Takes a machine off the books. The gain or loss is what it brought in, less what it was still worth. */
export async function removeFixedAsset(tx: Tx, equipmentId: string, received: Decimal): Promise<Line[]> {
  const a = await tx.fixedAsset.findUnique({ where: { equipmentId } });
  if (!a || a.assetStatus === "DISPOSED") return [];
  await tx.fixedAsset.update({ where: { id: a.id }, data: { assetStatus: "DISPOSED" } });
  const result = received.minus(D(a.acquisitionCost).minus(a.accumulatedDepreciation));
  return [
    { account: ACC.ACC_DEPRECIATION, debit: a.accumulatedDepreciation },
    { account: ACC.EQUIPMENT, credit: a.acquisitionCost },
    result.lt(0) ? { account: ACC.DISPOSAL_LOSS, debit: result.neg() } : { account: ACC.OTHER_INCOME, credit: result },
  ];
}

/** One month of depreciation for every asset that has not had it yet. Safe to run again. */
export async function runDepreciation(tx: Tx, periodId: string, actor: Actor) {
  const period = await tx.accountingPeriod.findUniqueOrThrow({ where: { id: periodId } });
  if (isoDate(period.startDate) > today()) throw new AppError("PERIOD_FUTURE");
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(710002)::text`;
  const assets = await tx.fixedAsset.findMany({ where: { assetStatus: "ACTIVE", acquisitionDate: { lte: period.endDate }, records: { none: { periodId } } } });
  let total = ZERO;
  let count = 0;
  for (const a of assets) {
    const amount = monthlyDepreciation({ cost: a.acquisitionCost, residual: a.residualValue, months: a.usefulLifeMonths, accumulated: a.accumulatedDepreciation });
    if (amount.isZero()) continue;
    const accumulated = D(a.accumulatedDepreciation).plus(amount);
    await tx.depreciationRecord.create({ data: { fixedAssetId: a.id, periodId, depreciationAmount: amount, accumulatedDepreciation: accumulated } });
    await tx.fixedAsset.update({ where: { id: a.id }, data: { accumulatedDepreciation: accumulated, assetStatus: accumulated.gte(D(a.acquisitionCost).minus(a.residualValue)) ? "FULLY_DEPRECIATED" : "ACTIVE" } });
    total = total.plus(amount);
    count++;
  }
  if (!count) throw new AppError("NOTHING_TO_DEPRECIATE", { period: period.periodName });
  await postJournal(tx, { date: period.endDate, description: `Depreciation ${period.periodName}`, type: "DEPRECIATION", id: randomUUID(), no: period.periodName, actor, lines: [{ account: ACC.DEPRECIATION, debit: total }, { account: ACC.ACC_DEPRECIATION, credit: total }] });
  await audit(tx, actor, { action: "DEPRECIATE", entityType: "accountingPeriod", entityId: periodId, label: period.periodName, after: { count, total } });
  return { count, total: total.toString() };
}

/** Closing a month: nothing may still be waiting in it, and the books must agree. */
export async function closePeriod(tx: Tx, periodId: string, actor: Actor) {
  await tx.$queryRaw`SELECT id::text FROM accounting_periods WHERE id = ${periodId}::uuid FOR UPDATE`;
  const p = await tx.accountingPeriod.findUniqueOrThrow({ where: { id: periodId } });
  if (p.status === "CLOSED") throw new AppError("ALREADY_DONE");
  if (await tx.accountingPeriod.count({ where: { endDate: { lt: p.startDate }, status: "OPEN", fiscalYearId: p.fiscalYearId, journalEntryFiscalPeriod: { some: {} } } })) throw new AppError("CLOSE_EARLIER_FIRST");
  const waiting = await pendingIn(tx, p.startDate, p.endDate);
  if (waiting) throw new AppError("PENDING_IN_PERIOD", { count: waiting });
  const check = await reconcile(tx);
  if (!check.ok) throw new AppError("NOT_RECONCILED");
  await tx.accountingPeriod.update({ where: { id: periodId }, data: { status: "CLOSED", closedAt: new Date(), closedById: actor.id } });
  await audit(tx, actor, { action: "CLOSE", entityType: "accountingPeriod", entityId: periodId, label: p.periodName });
}

export async function reopenPeriod(tx: Tx, periodId: string, reason: string, actor: Actor) {
  if (!reason.trim()) throw new AppError("REQUIRED", { field: "@f.reason" }, "reason");
  const p = await tx.accountingPeriod.findUniqueOrThrow({ where: { id: periodId } });
  if (p.status === "OPEN") throw new AppError("ALREADY_DONE");
  await tx.accountingPeriod.update({ where: { id: periodId }, data: { status: "OPEN", closedAt: null, closedById: null } });
  await audit(tx, actor, { action: "REOPEN", entityType: "accountingPeriod", entityId: periodId, label: p.periodName, after: { reason } });
}

const DATED = ["goodsReceipt", "stockIssue", "stockAdjustment", "stockCount", "openingStock", "purchaseReturn", "supplierPayment", "expense", "customerReceivable", "customerPayment", "assetDisposal", "equipmentMaintenance", "journalEntry"] as const;
export async function pendingIn(tx: Tx, from: Date | undefined, to: Date) {
  let n = 0;
  for (const m of DATED)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    n += await (tx as any)[m].count({ where: { status: "PENDING", docDate: { lte: to, ...(from && { gte: from }) } } });
  return n;
}

/** The sub-ledgers against the general ledger: stock, machines, what is owed and what is due. */
export async function reconcile(tx: Tx) {
  const ledger = async (code: string) => {
    const [r] = await tx.$queryRaw<{ v: Decimal | null }[]>`
      SELECT SUM(l.base_debit - l.base_credit) AS v FROM journal_lines l JOIN journal_entries e ON e.id = l.journal_entry_id JOIN accounts a ON a.id = l.account_id
      WHERE e.status IN ('POSTED','REVERSED') AND a.account_code = ${code}`;
    return D(r.v);
  };
  const stock = await tx.materialBalance.aggregate({ _sum: { totalValue: true } });
  const assets = await tx.fixedAsset.findMany({ where: { assetStatus: { not: "DISPOSED" } }, select: { acquisitionCost: true, accumulatedDepreciation: true } });
  const ap = await tx.supplierInvoice.aggregate({ _sum: { balance: true }, where: { status: { not: "CANCELLED" } } });
  const ar = await tx.customerReceivable.aggregate({ _sum: { balance: true }, where: { status: "APPROVED" } });
  const all = await tx.$queryRaw<{ v: Decimal | null }[]>`SELECT SUM(l.base_debit - l.base_credit) AS v FROM journal_lines l JOIN journal_entries e ON e.id = l.journal_entry_id WHERE e.status IN ('POSTED','REVERSED')`;
  const rows = [
    { key: "inventory", detail: D(stock._sum.totalValue), ledger: await ledger(ACC.INVENTORY) },
    { key: "equipment", detail: sum(assets.map((a) => a.acquisitionCost)), ledger: await ledger(ACC.EQUIPMENT) },
    { key: "depreciation", detail: sum(assets.map((a) => a.accumulatedDepreciation)), ledger: (await ledger(ACC.ACC_DEPRECIATION)).neg() },
    { key: "payable", detail: D(ap._sum.balance), ledger: (await ledger(ACC.PAYABLE)).neg() },
    { key: "receivable", detail: D(ar._sum.balance), ledger: await ledger(ACC.RECEIVABLE) },
    { key: "journals", detail: D(all[0].v), ledger: ZERO },
  ];
  return { ok: rows.every((r) => r.detail.eq(r.ledger)), rows: rows.map((r) => ({ key: r.key, detail: r.detail.toString(), ledger: r.ledger.toString(), ok: r.detail.eq(r.ledger) })) };
}
