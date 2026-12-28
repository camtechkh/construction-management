import { D, documentTotals, lineTotal, money, sum, toBase, ZERO } from "@/lib/calculations";
import { AppError } from "@/lib/errors";
import { formatMoney } from "@/lib/utils";
import { ACC, cashLedgerAccount, payState, postJournal, removeFixedAsset, reverseJournal, type Line } from "@/services/accounting.service";
import { assertStatus } from "@/services/equipment.service";
import { lockMaterials, moveStock } from "@/services/inventory.service";
import type { Ctx, Doc, Handler } from "../handler";
import { noRepeats } from "../inventory/posting";

function wholeUnits(items: Doc[]) {
  items.forEach((i, n) => {
    if (i.itemType === "EQUIPMENT" && !Number.isInteger(Number(i.quantity))) throw new AppError("LINE_WHOLE_UNITS", { line: n + 1 }, `items.${n}.quantity`);
  });
}

const request: Handler = {
  include: { project: true, items: true },
  summary: (d) => d.project?.nameKh,
  amount: (d) => sum(d.items.map((i: Doc) => money(D(i.quantity).times(i.estimatedCost)))),
  async prepare(_c, _h, items) {
    wholeUnits(items);
  },
  async cancel(c, d) {
    if (await c.tx.purchaseOrder.count({ where: { purchaseRequestId: d.id, status: { notIn: ["CANCELLED", "REJECTED"] } } })) throw new AppError("HAS_ORDERS");
  },
};

const order: Handler = {
  include: { supplier: true, items: true },
  summary: (d) => d.supplier?.name,
  amount: (d) => toBase(d.total, d.currency, d.exchangeRate),
  async prepare(_c, h, items) {
    wholeUnits(items);
    items.forEach((i, n) => {
      i.total = lineTotal(i as never);
      if (i.total.lt(0)) throw new AppError("LINE_DISCOUNT", { line: n + 1 }, `items.${n}.discount`);
    });
    Object.assign(h, documentTotals(items as never));
  },
  async cancel(c, d) {
    if (d.items.some((i: Doc) => D(i.receivedQty).gt(0)) || (await c.tx.goodsReceipt.count({ where: { purchaseOrderId: d.id, status: "PENDING" } }))) throw new AppError("ORDER_RECEIVED");
  },
};

/** The line of the receipt being returned, with its cost per unit in USD. */
async function received(c: Ctx, d: Doc, i: Doc, line: number) {
  const r = i.receiptItemId ? await c.tx.goodsReceiptItem.findUnique({ where: { id: i.receiptItemId }, include: { parent: true, units: { include: { equipment: true } } } }) : null;
  if (!r || r.parentId !== d.receiptId || r.parent.status !== "APPROVED") throw new AppError("LINE_NOT_ON_RECEIPT", { line });
  if (i.materialId && r.materialId !== i.materialId) throw new AppError("LINE_NOT_ON_RECEIPT", { line });
  if (i.equipmentId && !r.units.some((u) => u.equipmentId === i.equipmentId)) throw new AppError("LINE_NOT_ON_RECEIPT", { line });
  const left = D(r.quantity).minus(r.returnedQty);
  if (D(i.quantity).gt(left)) throw new AppError("LINE_OVER_RETURN", { line, left: left.toString() }, `items.${line - 1}.quantity`);
  const value = toBase(r.total, r.parent.currency, r.parent.exchangeRate);
  const unit = i.equipmentId ? D(r.units.find((u) => u.equipmentId === i.equipmentId)!.equipment.purchasePrice) : value.div(r.quantity);
  return { row: r, unit };
}

const purchaseReturn: Handler = {
  include: { receipt: { include: { supplier: true } }, items: true },
  summary: (d) => d.receipt?.supplier.name,
  amount: (d) => d.total,
  async prepare(c, h, items) {
    noRepeats(items, "equipmentId");
    let total = ZERO;
    for (const [n, i] of items.entries()) {
      if (i.equipmentId) i.quantity = "1";
      const { unit } = await received(c, h, i, n + 1);
      i.unitCost = unit.toDecimalPlaces(6);
      total = total.plus(money(unit.times(i.quantity)));
    }
    h.total = total;
  },
  async post(c, d) {
    const { tx } = c;
    await tx.$queryRaw`SELECT id::text FROM goods_receipts WHERE id = ${d.receiptId}::uuid FOR UPDATE`;
    await lockMaterials(tx, d.items.map((i: Doc) => i.materialId));
    const lines: Line[] = [];
    let total = ZERO;
    let stock = ZERO;
    let goods = ZERO;
    for (const [n, i] of d.items.entries()) {
      const { row, unit } = await received(c, d, i, n + 1);
      const value = money(unit.times(i.quantity));
      total = total.plus(value);
      if (i.materialId) {
        goods = goods.plus(value);
        stock = stock.plus((await moveStock(tx, { type: "PURCHASE_RETURN", id: d.id, no: d.docNo, date: d.docDate, materialId: i.materialId, movement: "PURCHASE_RETURN", quantityOut: i.quantity })).total);
      } else {
        await assertStatus(tx, i.equipmentId, ["AVAILABLE", "DAMAGED", "UNDER_REPAIR"]);
        lines.push(...(await removeFixedAsset(tx, i.equipmentId, value)));
        await tx.equipment.update({ where: { id: i.equipmentId }, data: { status: "RETIRED" } });
      }
      await tx.goodsReceiptItem.update({ where: { id: row.id }, data: { returnedQty: { increment: i.quantity } } });
    }
    // Goods leave at the average cost but are refunded at what was paid for them.
    lines.push({ account: ACC.INVENTORY, credit: stock }, { account: ACC.STOCK_DIFFERENCE, debit: stock.minus(goods) });
    if (d.refundAccountId) lines.push({ accountId: await cashLedgerAccount(tx, d.refundAccountId, "USD"), debit: total });
    else {
      const [inv] = await tx.$queryRaw<{ id: string }[]>`SELECT id::text FROM supplier_invoices WHERE source_type = 'GOODS_RECEIPT' AND source_id = ${d.receiptId}::uuid FOR UPDATE`;
      const bill = await tx.supplierInvoice.findUniqueOrThrow({ where: { id: inv.id } });
      if (total.gt(bill.balance)) throw new AppError("REFUND_ACCOUNT", { balance: formatMoney(bill.balance), total: formatMoney(total) }, "refundAccountId");
      const invoiceTotal = D(bill.total).minus(total);
      await tx.supplierInvoice.update({ where: { id: bill.id }, data: { total: invoiceTotal, balance: D(bill.balance).minus(total), status: payState(invoiceTotal, bill.paidAmount) } });
      lines.push({ account: ACC.PAYABLE, debit: total });
    }
    await postJournal(tx, { date: d.docDate, description: `Purchase return ${d.docNo} - ${d.receipt.supplier.name}`, type: "PURCHASE_RETURN", id: d.id, no: d.docNo, actor: c.actor, lines });
  },
};

const payment: Handler = {
  include: { supplierInvoice: { include: { supplier: true } } },
  summary: (d) => `${d.supplierInvoice.supplier.name} / ${d.supplierInvoice.invoiceNo}`,
  amount: (d) => d.baseAmount,
  async prepare(c, h) {
    await cashLedgerAccount(c.tx, h.cashAccountId, h.currency);
    h.baseAmount = toBase(h.amount, h.currency, h.exchangeRate);
    const inv = await c.tx.supplierInvoice.findUnique({ where: { id: h.supplierInvoiceId } });
    if (!inv || inv.status === "CANCELLED") throw new AppError("BAD_CHOICE", { field: "@f.supplierInvoiceId" }, "supplierInvoiceId");
    if (h.baseAmount.gt(inv.balance)) throw new AppError("OVERPAID", { balance: formatMoney(inv.balance) }, "amount");
  },
  async post(c, d) {
    await c.tx.$queryRaw`SELECT id::text FROM supplier_invoices WHERE id = ${d.supplierInvoiceId}::uuid FOR UPDATE`;
    const inv = await c.tx.supplierInvoice.findUniqueOrThrow({ where: { id: d.supplierInvoiceId } });
    if (D(d.baseAmount).gt(inv.balance)) throw new AppError("OVERPAID", { balance: formatMoney(inv.balance) });
    const paid = D(inv.paidAmount).plus(d.baseAmount);
    await c.tx.supplierInvoice.update({ where: { id: inv.id }, data: { paidAmount: paid, balance: D(inv.total).minus(paid), status: payState(inv.total, paid) } });
    const money = { currency: d.currency, exchangeRate: d.exchangeRate };
    await postJournal(c.tx, {
      date: d.docDate, description: `Supplier payment ${d.docNo} - ${d.supplierInvoice.supplier.name}`, type: "SUPPLIER_PAYMENT", id: d.id, no: d.docNo, actor: c.actor,
      lines: [{ account: ACC.PAYABLE, debit: d.baseAmount, ...money }, { accountId: await cashLedgerAccount(c.tx, d.cashAccountId, d.currency), credit: d.baseAmount, ...money }],
    });
  },
  async reverse(c, d) {
    await c.tx.$queryRaw`SELECT id::text FROM supplier_invoices WHERE id = ${d.supplierInvoiceId}::uuid FOR UPDATE`;
    const inv = await c.tx.supplierInvoice.findUniqueOrThrow({ where: { id: d.supplierInvoiceId } });
    const paid = D(inv.paidAmount).minus(d.baseAmount);
    await c.tx.supplierInvoice.update({ where: { id: inv.id }, data: { paidAmount: paid, balance: D(inv.total).minus(paid), status: payState(inv.total, paid) } });
    await reverseJournal(c.tx, "SUPPLIER_PAYMENT", d.id, c.actor);
  },
};

export const purchasingHandlers = { PURCHASE_REQUEST: request, PURCHASE_ORDER: order, PURCHASE_RETURN: purchaseReturn, SUPPLIER_PAYMENT: payment };
