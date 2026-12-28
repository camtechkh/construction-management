import "server-only";
import { D } from "@/lib/calculations";
import { prisma } from "@/lib/prisma";
import { plain, today } from "@/lib/utils";
import type { DocKey } from "@/types/defs";

type Values = Record<string, unknown>;
export type Prefill = { header?: Values; items?: Values[] };

export async function latestRate() {
  const r = await prisma.exchangeRate.findFirst({ where: { effectiveDate: { lte: new Date(`${today()}T00:00:00Z`) } }, orderBy: { effectiveDate: "desc" } });
  return r?.rate.toString() ?? "4100";
}

/** Fills a new document from the one it follows: an order from its request, a receipt from its order. */
export async function prefill(type: DocKey, field: string, id: string): Promise<Prefill> {
  const machine = (i: Values) => ({ itemType: i.itemType, materialId: i.materialId, nameKh: i.nameKh, nameEn: i.nameEn, categoryId: i.categoryId, brand: i.brand, model: i.model });
  if (type === "PURCHASE_ORDER" && field === "purchaseRequestId") {
    const r = await prisma.purchaseRequest.findUnique({ where: { id }, include: { items: true } });
    return r ? { items: plain(r.items).map((i) => ({ ...machine(i), quantity: i.quantity, unitCost: i.estimatedCost })) } : {};
  }
  if (type === "GOODS_RECEIPT" && field === "purchaseOrderId") {
    const o = await prisma.purchaseOrder.findUnique({ where: { id }, include: { items: true } });
    if (!o) return {};
    const items = o.items.filter((i) => D(i.receivedQty).lt(i.quantity)).map((i) => {
      const left = D(i.quantity).minus(i.receivedQty);
      // Discount and tax follow the part that is delivered.
      const part = (v: typeof i.tax) => D(v).times(left).div(i.quantity).toDecimalPlaces(2).toString();
      return { ...machine(i as Values), purchaseOrderItemId: i.id, quantity: left.toString(), unitCost: i.unitCost.toString(), discount: part(i.discount), tax: part(i.tax), condition: "NEW" };
    });
    return { header: { supplierId: o.supplierId, currency: o.currency, exchangeRate: o.exchangeRate.toString() }, items };
  }
  if (type === "STOCK_ISSUE" && field === "reservationId") {
    const r = await prisma.stockReservation.findUnique({ where: { id }, include: { items: true } });
    if (!r) return {};
    return { header: { projectId: r.projectId, requestedBy: r.requestedBy }, items: r.items.filter((i) => D(i.issuedQty).lt(i.approvedQty)).map((i) => ({ itemType: i.itemType, materialId: i.materialId, equipmentId: i.equipmentId, quantity: D(i.approvedQty).minus(i.issuedQty).toString() })) };
  }
  if (type === "PURCHASE_RETURN" && field === "receiptId") {
    const r = await prisma.goodsReceipt.findUnique({ where: { id }, include: { items: { include: { units: { include: { equipment: true } } } } } });
    if (!r) return {};
    return {
      items: r.items.flatMap((i): Values[] =>
        i.materialId
          ? [{ receiptItemId: i.id, itemType: "MATERIAL", materialId: i.materialId, quantity: D(i.quantity).minus(i.returnedQty).toString() }]
          : i.units.filter((u) => u.equipment.status !== "RETIRED").map((u) => ({ receiptItemId: i.id, itemType: "EQUIPMENT", equipmentId: u.equipmentId, quantity: "1" })),
      ).filter((i) => i.quantity !== "0"),
    };
  }
  if (type === "SUPPLIER_PAYMENT" && field === "supplierInvoiceId") {
    const i = await prisma.supplierInvoice.findUnique({ where: { id } });
    return i ? { header: { amount: i.balance.toString(), currency: "USD" } } : {};
  }
  if (type === "CUSTOMER_PAYMENT" && field === "receivableId") {
    const i = await prisma.customerReceivable.findUnique({ where: { id } });
    return i ? { header: { amount: i.balance.toString(), currency: "USD" } } : {};
  }
  return {};
}
