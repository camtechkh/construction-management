import { randomUUID } from "node:crypto";
import { D, isBalanced, money, sum, toBase, ZERO } from "@/lib/calculations";
import { AppError } from "@/lib/errors";
import { formatMoney } from "@/lib/utils";
import { ACC, addSupplierInvoice, cancelSupplierInvoice, cashLedgerAccount, openPeriod, payState, postJournal, recordBankLines, reverseJournal, type Line } from "@/services/accounting.service";
import { assertAvailable, lockMaterials, moveStock, reverseMovements } from "@/services/inventory.service";
import type { Doc, Handler } from "../handler";

const expense: Handler = {
  include: { category: true, supplier: true, project: true },
  summary: (d) => d.description,
  amount: (d) => d.baseAmount,
  async prepare(c, h) {
    if (!h.cashAccountId && !h.supplierId) throw new AppError("PAY_FROM", {}, "cashAccountId");
    if (h.cashAccountId) await cashLedgerAccount(c.tx, h.cashAccountId, h.currency);
    h.baseAmount = toBase(h.amount, h.currency, h.exchangeRate);
    if (h.baseAmount.isZero()) throw new AppError("NOT_POSITIVE", { field: "@f.amount" }, "amount");
  },
  async post(c, d) {
    const currency = { currency: d.currency, exchangeRate: d.exchangeRate };
    await postJournal(c.tx, {
      date: d.docDate, description: `Expense ${d.docNo} - ${d.description}`.slice(0, 300), type: "EXPENSE", id: d.id, no: d.docNo, actor: c.actor,
      lines: [{ accountId: d.category.accountId, debit: d.baseAmount, projectId: d.projectId, ...currency }, d.cashAccountId ? { accountId: await cashLedgerAccount(c.tx, d.cashAccountId, d.currency), credit: d.baseAmount, ...currency } : { account: ACC.PAYABLE, credit: d.baseAmount, ...currency }],
    });
    if (!d.cashAccountId) await addSupplierInvoice(c.tx, { supplierId: d.supplierId, type: "EXPENSE", id: d.id, no: d.docNo, date: d.docDate, dueDate: d.dueDate, total: D(d.baseAmount) });
    if (d.projectId) await c.tx.projectExpense.create({ data: { projectId: d.projectId, expenseType: "EXPENSE", description: d.description, amount: d.baseAmount, expenseDate: d.docDate, sourceType: "EXPENSE", sourceId: d.id } });
  },
  async reverse(c, d) {
    await cancelSupplierInvoice(c.tx, "EXPENSE", d.id);
    await c.tx.projectExpense.deleteMany({ where: { sourceType: "EXPENSE", sourceId: d.id } });
    await reverseJournal(c.tx, "EXPENSE", d.id, c.actor);
  },
};

const journal: Handler = {
  include: { items: true },
  summary: (d) => d.description,
  amount: (d) => sum(d.items.map((i: Doc) => i.baseDebit)),
  async prepare(c, h, items) {
    for (const [n, i] of items.entries()) {
      if (D(i.debit).isZero() === D(i.credit).isZero()) throw new AppError("LINE_ONE_SIDE", { line: n + 1 }, `items.${n}.debit`);
      i.exchangeRate = i.currency === "USD" ? "1" : i.exchangeRate;
      i.baseDebit = toBase(i.debit, i.currency, i.exchangeRate);
      i.baseCredit = toBase(i.credit, i.currency, i.exchangeRate);
    }
    if (!isBalanced(items as never)) throw new AppError("JOURNAL_UNBALANCED_BY", { debit: formatMoney(sum(items.map((i) => i.baseDebit))), credit: formatMoney(sum(items.map((i) => i.baseCredit))) });
    // Stock, machines, suppliers and customers keep their own details. A free entry on those accounts would make the two disagree.
    const own = await c.tx.account.findFirst({ where: { id: { in: items.map((i) => i.accountId) }, code: { in: [ACC.INVENTORY, ACC.EQUIPMENT, ACC.ACC_DEPRECIATION, ACC.PAYABLE, ACC.RECEIVABLE] } } });
    if (own) throw new AppError("CONTROL_ACCOUNT", { code: own.code, name: own.nameEn });
    h.fiscalPeriodId = (await openPeriod(c.tx, h.docDate)).id;
    if (!h.referenceId) Object.assign(h, { referenceType: "JOURNAL_ENTRY", referenceId: randomUUID() });
  },
  async post(c, d) {
    await openPeriod(c.tx, d.docDate);
    if (!isBalanced(d.items)) throw new AppError("JOURNAL_UNBALANCED");
    await recordBankLines(c.tx, d as never, d.items, "JOURNAL_ENTRY");
  },
  async reverse(c, d) {
    await reverseJournal(c.tx, "JOURNAL_ENTRY", d.referenceId, c.actor);
  },
};

const invoice: Handler = {
  include: { items: { include: { material: true } }, project: true },
  summary: (d) => d.customerName,
  amount: (d) => d.total,
  async prepare(c, h, items) {
    // The name and address are kept on the invoice as they were on the day of the sale.
    const customer = await c.tx.customer.findUnique({ where: { id: h.customerId } });
    if (!customer) throw new AppError("BAD_CHOICE", { field: "@f.customerId" }, "customerId");
    Object.assign(h, { customerName: customer.name, customerPhone: customer.phone, customerAddress: customer.address });
    for (const [n, i] of items.entries()) {
      if (!i.materialId && !i.description) throw new AppError("LINE_REQUIRED", { line: n + 1, field: "@f.description" }, `items.${n}.description`);
      i.total = money(D(i.quantity).times(i.unitPrice));
    }
    await assertAvailable(c.tx, items.filter((i) => i.materialId) as never);
    h.subtotal = sum(items.map((i) => i.total));
    h.total = h.subtotal.minus(D(h.discount)).plus(D(h.tax));
    if (D(h.discount).gt(h.subtotal)) throw new AppError("DISCOUNT_TOO_BIG", {}, "discount");
    if (h.total.isZero()) throw new AppError("NOT_POSITIVE", { field: "@f.total" });
    h.balance = h.total;
    if (h.dueDate && h.dueDate < h.docDate) throw new AppError("DATE_ORDER", { field: "@f.dueDate" }, "dueDate");
  },
  async post(c, d) {
    await lockMaterials(c.tx, d.items.map((i: Doc) => i.materialId));
    let cost = ZERO;
    for (const i of d.items) {
      if (!i.materialId) continue;
      const m = await moveStock(c.tx, { type: "CUSTOMER_INVOICE", id: d.id, no: d.docNo, date: d.docDate, projectId: d.projectId, materialId: i.materialId, movement: "SALE", quantityOut: i.quantity });
      await c.tx.customerReceivableItem.update({ where: { id: i.id }, data: { unitCost: m.unitCost } });
      cost = cost.plus(m.total);
    }
    const lines: Line[] = [
      { account: ACC.RECEIVABLE, debit: d.total }, { account: ACC.SALES, credit: D(d.subtotal).minus(d.discount), projectId: d.projectId }, { account: ACC.TAX, credit: d.tax },
      { account: ACC.COST_OF_SALES, debit: cost, projectId: d.projectId }, { account: ACC.INVENTORY, credit: cost },
    ];
    await postJournal(c.tx, { date: d.docDate, description: `Customer invoice ${d.docNo} - ${d.customerName}`, type: "CUSTOMER_INVOICE", id: d.id, no: d.docNo, actor: c.actor, lines });
  },
  async reverse(c, d) {
    if (await c.tx.customerPayment.count({ where: { receivableId: d.id, status: { in: ["APPROVED", "PENDING"] } } })) throw new AppError("HAS_PAYMENTS", { no: d.docNo });
    await reverseMovements(c.tx, { type: "CUSTOMER_INVOICE", id: d.id, no: d.docNo });
    await c.tx.customerReceivable.update({ where: { id: d.id }, data: { balance: 0, paymentStatus: "CANCELLED" } });
    await reverseJournal(c.tx, "CUSTOMER_INVOICE", d.id, c.actor);
  },
};

const receipt: Handler = {
  include: { receivable: true },
  summary: (d) => `${d.receivable.customerName} / ${d.receivable.docNo}`,
  amount: (d) => d.baseAmount,
  async prepare(c, h) {
    await cashLedgerAccount(c.tx, h.cashAccountId, h.currency);
    h.baseAmount = toBase(h.amount, h.currency, h.exchangeRate);
    const r = await c.tx.customerReceivable.findUnique({ where: { id: h.receivableId } });
    if (!r || r.status !== "APPROVED") throw new AppError("BAD_CHOICE", { field: "@f.receivableId" }, "receivableId");
    if (h.baseAmount.gt(r.balance)) throw new AppError("OVERPAID", { balance: formatMoney(r.balance) }, "amount");
  },
  async post(c, d) {
    await c.tx.$queryRaw`SELECT id::text FROM customer_receivables WHERE id = ${d.receivableId}::uuid FOR UPDATE`;
    const r = await c.tx.customerReceivable.findUniqueOrThrow({ where: { id: d.receivableId } });
    if (D(d.baseAmount).gt(r.balance)) throw new AppError("OVERPAID", { balance: formatMoney(r.balance) });
    const paid = D(r.paid).plus(d.baseAmount);
    await c.tx.customerReceivable.update({ where: { id: r.id }, data: { paid, balance: D(r.total).minus(paid), paymentStatus: payState(r.total, paid) } });
    const currency = { currency: d.currency, exchangeRate: d.exchangeRate };
    await postJournal(c.tx, {
      date: d.docDate, description: `Customer payment ${d.docNo} - ${r.customerName}`, type: "CUSTOMER_PAYMENT", id: d.id, no: d.docNo, actor: c.actor,
      lines: [{ accountId: await cashLedgerAccount(c.tx, d.cashAccountId, d.currency), debit: d.baseAmount, ...currency }, { account: ACC.RECEIVABLE, credit: d.baseAmount, ...currency }],
    });
  },
  async reverse(c, d) {
    await c.tx.$queryRaw`SELECT id::text FROM customer_receivables WHERE id = ${d.receivableId}::uuid FOR UPDATE`;
    const r = await c.tx.customerReceivable.findUniqueOrThrow({ where: { id: d.receivableId } });
    const paid = D(r.paid).minus(d.baseAmount);
    await c.tx.customerReceivable.update({ where: { id: r.id }, data: { paid, balance: D(r.total).minus(paid), paymentStatus: payState(r.total, paid) } });
    await reverseJournal(c.tx, "CUSTOMER_PAYMENT", d.id, c.actor);
  },
};

export const accountingHandlers = { EXPENSE: expense, JOURNAL_ENTRY: journal, CUSTOMER_INVOICE: invoice, CUSTOMER_PAYMENT: receipt };
