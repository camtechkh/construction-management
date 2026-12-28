import type Decimal from "decimal.js";
import { D, documentTotals, lineTotal, money, sum, toBase, ZERO } from "@/lib/calculations";
import { AppError } from "@/lib/errors";
import { isoDate, today } from "@/lib/utils";
import { ACC, addSupplierInvoice, cancelSupplierInvoice, cashLedgerAccount, postJournal, reverseJournal, type Line } from "@/services/accounting.service";
import { assertStatus, checkUnits, lockEquipment, registerUnits } from "@/services/equipment.service";
import { assertAvailable, availableNow, lockMaterials, moveStock, releaseReservation, reserve, reverseMovements, warehouseId } from "@/services/inventory.service";
import { nextNumber } from "@/services/numbering.service";
import { notifyAdmins } from "@/services/notification.service";
import type { Ctx, Doc, Handler } from "../handler";

const ref = (d: Doc, type: Parameters<typeof moveStock>[1]["type"]) => ({ type, id: d.id as string, no: d.docNo as string, date: d.docDate as Date });
const materials = (items: Doc[]) => items.filter((i) => i.materialId);
const machines = (items: Doc[]) => items.filter((i) => i.equipmentId);

/** The same material or machine twice on one document is nearly always a slip. */
export function noRepeats(items: Doc[], ...keys: string[]) {
  const seen = new Set<string>();
  items.forEach((i, n) => {
    for (const k of keys) {
      if (!i[k]) continue;
      if (seen.has(i[k])) throw new AppError("LINE_REPEATED", { line: n + 1 }, `items.${n}.${k}`);
      seen.add(i[k]);
    }
  });
}

/** Lost or never delivered materials are found out here, not when the clerk is long gone. */
async function lowStockNote(c: Ctx, items: Doc[]) {
  for (const i of materials(items)) {
    const m = await c.tx.material.findUniqueOrThrow({ where: { id: i.materialId } });
    const free = await availableNow(c.tx, i.materialId);
    if (D(m.minStock).gt(0) && free.lt(m.minStock))
      await notifyAdmins(c.tx, { type: "LOW_STOCK", title: "note.lowStockOne", params: { name: `${m.code} ${m.nameKh}`, count: free.toString() }, link: `/materials/${m.id}` });
  }
}

/** A machine that came in with a document may only go back out untouched. */
async function removeUnits(c: Ctx, ids: string[]) {
  for (const id of ids) {
    const e = await assertStatus(c.tx, id, ["AVAILABLE", "IN_USE", "UNDER_REPAIR", "DAMAGED"]);
    const used = (await c.tx.equipmentAssignment.count({ where: { equipmentId: id, issueId: { not: null } } })) + (await c.tx.equipmentMaintenance.count({ where: { equipmentId: id, status: { not: "CANCELLED" } } })) + (await c.tx.depreciationRecord.count({ where: { fixedAsset: { equipmentId: id } } }));
    if (used) throw new AppError("EQUIPMENT_USED", { code: e.code });
    await c.tx.equipmentAssignment.updateMany({ where: { equipmentId: id, status: "ACTIVE" }, data: { status: "CANCELLED" } });
    await c.tx.equipment.update({ where: { id }, data: { status: "RETIRED", currentHolder: null, currentProjectId: null } });
    await c.tx.fixedAsset.updateMany({ where: { equipmentId: id }, data: { assetStatus: "DISPOSED" } });
  }
}

const receipt: Handler = {
  include: { supplier: true, items: { include: { units: true } } },
  summary: (d) => d.supplier?.name,
  amount: (d) => toBase(d.total, d.currency, d.exchangeRate),
  async prepare(c, h, items) {
    h.warehouseId = await warehouseId(c.tx);
    if (h.cashAccountId) await cashLedgerAccount(c.tx, h.cashAccountId, h.currency);
    const po = h.purchaseOrderId ? await c.tx.purchaseOrder.findUnique({ where: { id: h.purchaseOrderId }, include: { items: true } }) : null;
    if (po && po.supplierId !== h.supplierId) throw new AppError("PO_OTHER_SUPPLIER", { no: po.docNo }, "supplierId");
    if (po && !["APPROVED", "PARTIALLY_RECEIVED"].includes(po.status)) throw new AppError("PO_NOT_OPEN", { no: po.docNo }, "purchaseOrderId");
    for (const [n, i] of items.entries()) {
      if (i.itemType === "EQUIPMENT") await checkUnits(c.tx, i, n + 1);
      i.total = lineTotal(i as never);
      if (i.total.lt(0)) throw new AppError("LINE_DISCOUNT", { line: n + 1 }, `items.${n}.discount`);
      const line = po?.items.find((p) => p.id === i.purchaseOrderItemId);
      if (!line) i.purchaseOrderItemId = null;
      else if (D(i.quantity).gt(D(line.quantity).minus(line.receivedQty))) throw new AppError("LINE_OVER_ORDER", { line: n + 1, left: D(line.quantity).minus(line.receivedQty).toString() }, `items.${n}.quantity`);
    }
    Object.assign(h, documentTotals(items as never));
  },
  async post(c, d) {
    const { tx, actor } = c;
    if (d.purchaseOrderId) await tx.$queryRaw`SELECT id::text FROM purchase_orders WHERE id = ${d.purchaseOrderId}::uuid FOR UPDATE`;
    await lockMaterials(tx, d.items.map((i: Doc) => i.materialId));
    let stock = ZERO;
    let assets = ZERO;
    for (const [n, i] of d.items.entries()) {
      const value = toBase(i.total, d.currency, d.exchangeRate);
      if (i.materialId) {
        await moveStock(tx, { ...ref(d, "GOODS_RECEIPT"), materialId: i.materialId, movement: "RECEIPT", quantityIn: i.quantity, value });
        stock = stock.plus(value);
      } else {
        await checkUnits(tx, i, n + 1);
        const units = await registerUnits(tx, { ...(i as Doc), quantity: Number(i.quantity), supplierId: d.supplierId } as never, value, d.docDate, actor);
        await tx.goodsReceiptUnit.createMany({ data: units.map((u) => ({ receiptItemId: i.id, equipmentId: u.id })) });
        assets = assets.plus(value);
      }
      if (i.purchaseOrderItemId) {
        const line = await tx.purchaseOrderItem.findUniqueOrThrow({ where: { id: i.purchaseOrderItemId } });
        const left = D(line.quantity).minus(line.receivedQty);
        if (D(i.quantity).gt(left)) throw new AppError("LINE_OVER_ORDER", { line: n + 1, left: left.toString() });
        await tx.purchaseOrderItem.update({ where: { id: line.id }, data: { receivedQty: { increment: i.quantity } } });
      }
    }
    const total = stock.plus(assets);
    const credit: Line = d.cashAccountId ? { accountId: await cashLedgerAccount(tx, d.cashAccountId, d.currency), credit: total, currency: d.currency, exchangeRate: d.exchangeRate } : { account: ACC.PAYABLE, credit: total, currency: d.currency, exchangeRate: d.exchangeRate };
    await postJournal(tx, {
      date: d.docDate, description: `Goods receipt ${d.docNo} - ${d.supplier.name}`, type: "GOODS_RECEIPT", id: d.id, no: d.docNo, actor,
      lines: [{ account: ACC.INVENTORY, debit: stock }, { account: ACC.EQUIPMENT, debit: assets }, credit],
    });
    await addSupplierInvoice(tx, { supplierId: d.supplierId, type: "GOODS_RECEIPT", id: d.id, no: d.docNo, invoiceNo: d.supplierInvoiceNo, date: d.docDate, dueDate: d.dueDate, total, paid: !!d.cashAccountId, purchaseOrderId: d.purchaseOrderId, receiptId: d.id });
    if (d.purchaseOrderId) await refreshOrder(c, d.purchaseOrderId);
  },
  async reverse(c, d) {
    if (d.items.some((i: Doc) => D(i.returnedQty).gt(0))) throw new AppError("HAS_RETURNS");
    await cancelSupplierInvoice(c.tx, "GOODS_RECEIPT", d.id);
    const difference = await reverseMovements(c.tx, { type: "GOODS_RECEIPT", id: d.id, no: d.docNo });
    await removeUnits(c, d.items.flatMap((i: Doc) => i.units.map((u: Doc) => u.equipmentId)));
    for (const i of d.items) if (i.purchaseOrderItemId) await c.tx.purchaseOrderItem.update({ where: { id: i.purchaseOrderItemId }, data: { receivedQty: { decrement: i.quantity } } });
    if (d.purchaseOrderId) await refreshOrder(c, d.purchaseOrderId);
    await reverseJournal(c.tx, "GOODS_RECEIPT", d.id, c.actor, leftover(difference));
  },
};

/** Value that stayed in stock because the goods were already mixed with others. */
const leftover = (difference: Decimal): Line[] => (difference.isZero() ? [] : [{ account: ACC.INVENTORY, debit: difference }, { account: ACC.STOCK_DIFFERENCE, credit: difference }]);

async function refreshOrder(c: Ctx, id: string) {
  const items = await c.tx.purchaseOrderItem.findMany({ where: { parentId: id } });
  const all = items.every((i) => D(i.receivedQty).gte(i.quantity));
  const some = items.some((i) => D(i.receivedQty).gt(0));
  await c.tx.purchaseOrder.update({ where: { id }, data: { status: all ? "RECEIVED" : some ? "PARTIALLY_RECEIVED" : "APPROVED" } });
}

/** What a reservation still holds of each material, and which machines it holds. */
async function held(c: Ctx, reservationId: string | null) {
  if (!reservationId) return { of: () => ZERO, equipment: [] as string[], items: [] };
  const r = await c.tx.stockReservation.findUniqueOrThrow({ where: { id: reservationId }, include: { items: true } });
  if (!["APPROVED", "PARTIALLY_ISSUED"].includes(r.status)) throw new AppError("RESERVATION_NOT_OPEN", { no: r.docNo }, "reservationId");
  return {
    of: (m: string) => sum(r.items.filter((i) => i.materialId === m).map((i) => D(i.approvedQty).minus(i.issuedQty))),
    equipment: r.items.filter((i) => i.equipmentId && D(i.approvedQty).gt(i.issuedQty)).map((i) => i.equipmentId!),
    items: r.items,
  };
}

const issue: Handler = {
  include: { project: true, items: true },
  summary: (d) => [d.project?.nameKh, d.receiverName].filter(Boolean).join(" / "),
  async prepare(c, h, items) {
    if (!h.projectId && !h.site) throw new AppError("PROJECT_OR_SITE", {}, "projectId");
    noRepeats(items, "materialId", "equipmentId");
    const r = await held(c, h.reservationId);
    await assertAvailable(c.tx, materials(items) as never, r.of);
    for (const i of machines(items)) {
      i.quantity = "1";
      await assertStatus(c.tx, i.equipmentId, r.equipment.includes(i.equipmentId) ? ["RESERVED", "AVAILABLE"] : ["AVAILABLE"]);
    }
    if (h.expectedReturnDate && h.expectedReturnDate < h.docDate) throw new AppError("DATE_ORDER", { field: "@f.expectedReturnDate" }, "expectedReturnDate");
  },
  async post(c, d) {
    const { tx, actor } = c;
    if (d.reservationId) await tx.$queryRaw`SELECT id::text FROM stock_reservations WHERE id = ${d.reservationId}::uuid FOR UPDATE`;
    const r = await held(c, d.reservationId);
    await lockMaterials(tx, d.items.map((i: Doc) => i.materialId));
    let total = ZERO;
    for (const i of materials(d.items)) {
      const take = D(i.quantity).lt(r.of(i.materialId)) ? D(i.quantity) : r.of(i.materialId);
      const moved = await moveStock(tx, { ...ref(d, "STOCK_ISSUE"), projectId: d.projectId, materialId: i.materialId, movement: "ISSUE", quantityOut: i.quantity, fromReserved: take });
      await tx.stockIssueItem.update({ where: { id: i.id }, data: { unitCost: moved.unitCost } });
      let left = take;
      for (const line of r.items.filter((x) => x.materialId === i.materialId)) {
        const part = left.lt(D(line.approvedQty).minus(line.issuedQty)) ? left : D(line.approvedQty).minus(line.issuedQty);
        if (part.gt(0)) await tx.stockReservationItem.update({ where: { id: line.id }, data: { issuedQty: { increment: part } } });
        left = left.minus(part);
      }
      total = total.plus(moved.total);
      if (d.projectId) await tx.projectMaterialUsage.create({ data: { projectId: d.projectId, materialId: i.materialId, issueItemId: i.id, usageDate: d.docDate, quantity: i.quantity, unitCost: moved.unitCost, totalCost: moved.total } });
    }
    for (const i of machines(d.items)) {
      const e = await assertStatus(tx, i.equipmentId, r.equipment.includes(i.equipmentId) ? ["RESERVED", "AVAILABLE"] : ["AVAILABLE"]);
      const a = await tx.equipmentAssignment.create({
        data: { assignmentNo: await nextNumber(tx, "ASG", d.docDate), equipmentId: e.id, issueId: d.id, projectId: d.projectId, issuedTo: d.receiverName, issueDate: d.docDate, expectedReturnDate: d.expectedReturnDate, issuedById: actor.id, purpose: d.purpose, accessoriesNote: i.accessoriesNote, conditionAtIssue: e.condition },
      });
      const accessories = await tx.equipmentAccessory.findMany({ where: { equipmentId: e.id, status: "ACTIVE" } });
      if (accessories.length) await tx.equipmentAccessoryMovement.createMany({ data: accessories.map((x) => ({ assignmentId: a.id, accessoryId: x.id, quantityIssued: x.quantity })) });
      await tx.equipment.update({ where: { id: e.id }, data: { status: "IN_USE", currentProjectId: d.projectId, currentHolder: d.receiverName } });
      const line = r.items.find((x) => x.equipmentId === e.id);
      if (line) await tx.stockReservationItem.update({ where: { id: line.id }, data: { issuedQty: 1 } });
    }
    await postJournal(tx, { date: d.docDate, description: `Stock issue ${d.docNo}${d.project ? ` - ${d.project.nameEn}` : ""}`, type: "STOCK_ISSUE", id: d.id, no: d.docNo, actor, lines: [{ account: ACC.PROJECT_MATERIAL, debit: total, projectId: d.projectId }, { account: ACC.INVENTORY, credit: total }] });
    if (d.reservationId) {
      const items = await tx.stockReservationItem.findMany({ where: { parentId: d.reservationId } });
      const done = items.every((i) => D(i.issuedQty).gte(i.approvedQty));
      await tx.stockReservation.update({ where: { id: d.reservationId }, data: { status: done ? "FULFILLED" : items.some((i) => D(i.issuedQty).gt(0)) ? "PARTIALLY_ISSUED" : "APPROVED" } });
    }
    await lowStockNote(c, d.items);
  },
  async reverse(c, d) {
    const assignments = await c.tx.equipmentAssignment.findMany({ where: { issueId: d.id }, include: { equipment: true } });
    for (const a of assignments) {
      if (a.status !== "ACTIVE") throw new AppError("ALREADY_RETURNED", { code: a.equipment.code });
      await lockEquipment(c.tx, a.equipmentId);
      await c.tx.equipmentAssignment.update({ where: { id: a.id }, data: { status: "CANCELLED" } });
      await c.tx.equipment.update({ where: { id: a.equipmentId }, data: { status: "AVAILABLE", currentHolder: null, currentProjectId: null } });
    }
    await reverseMovements(c.tx, { type: "STOCK_ISSUE", id: d.id, no: d.docNo });
    await c.tx.projectMaterialUsage.deleteMany({ where: { issueItem: { parentId: d.id } } });
    await reverseJournal(c.tx, "STOCK_ISSUE", d.id, c.actor);
  },
};

const reservation: Handler = {
  include: { project: true, items: true },
  summary: (d) => d.project?.nameKh,
  async prepare(c, h, items) {
    noRepeats(items, "materialId", "equipmentId");
    if (h.expiryDate && isoDate(h.expiryDate) < today()) throw new AppError("DATE_PAST", { field: "@f.expiryDate" }, "expiryDate");
    await assertAvailable(c.tx, materials(items) as never);
    for (const i of machines(items)) {
      i.quantity = "1";
      await assertStatus(c.tx, i.equipmentId, ["AVAILABLE"]);
    }
  },
  async post(c, d) {
    await lockMaterials(c.tx, d.items.map((i: Doc) => i.materialId));
    let approved = ZERO;
    for (const i of d.items) {
      const given = c.approvedQty?.[i.id];
      const quantity = given === undefined || i.equipmentId ? D(i.quantity) : D(given || 0);
      if (quantity.lt(0) || quantity.gt(i.quantity)) throw new AppError("APPROVED_TOO_MUCH");
      approved = approved.plus(quantity);
      await c.tx.stockReservationItem.update({ where: { id: i.id }, data: { approvedQty: quantity } });
      if (i.materialId) await reserve(c.tx, i.materialId, quantity);
      else {
        await assertStatus(c.tx, i.equipmentId, ["AVAILABLE"]);
        await c.tx.equipment.update({ where: { id: i.equipmentId }, data: { status: "RESERVED", currentProjectId: d.projectId } });
      }
    }
    if (approved.isZero()) throw new AppError("APPROVED_NOTHING");
  },
  async cancel(c, d) {
    await releaseReservation(c.tx, d.id, "CANCELLED");
  },
};

/** Applies counted differences: a shortage is a cost, a surplus reduces that cost. */
async function applyDifferences(c: Ctx, d: Doc, type: "STOCK_ADJUSTMENT" | "STOCK_COUNT", lines: { materialId: string; difference: Decimal }[]) {
  await lockMaterials(c.tx, lines.map((l) => l.materialId));
  let net = ZERO;
  for (const l of lines) {
    if (l.difference.isZero()) continue;
    const base = { ...ref(d, type), materialId: l.materialId, movement: type === "STOCK_COUNT" ? ("COUNT" as const) : ("ADJUSTMENT" as const) };
    if (l.difference.lt(0)) net = net.minus((await moveStock(c.tx, { ...base, quantityOut: l.difference.neg() })).total);
    else {
      const b = await c.tx.materialBalance.findFirstOrThrow({ where: { materialId: l.materialId } });
      net = net.plus((await moveStock(c.tx, { ...base, quantityIn: l.difference, value: money(l.difference.times(b.averageCost)) })).total);
    }
  }
  await postJournal(c.tx, { date: d.docDate, description: `${type === "STOCK_COUNT" ? "Stock count" : "Stock adjustment"} ${d.docNo}`, type, id: d.id, no: d.docNo, actor: c.actor, lines: [{ account: ACC.INVENTORY, debit: net }, { account: ACC.STOCK_DIFFERENCE, credit: net }] });
}

async function systemQuantity(c: Ctx, materialId: string) {
  const b = await c.tx.materialBalance.findFirst({ where: { materialId } });
  return D(b?.quantityOnHand);
}

const adjustment: Handler = {
  include: { items: true },
  summary: (d) => d.reason,
  async prepare(c, _h, items) {
    noRepeats(items, "materialId");
    for (const i of items) {
      i.systemQty = await systemQuantity(c, i.materialId);
      i.difference = D(i.physicalQty).minus(i.systemQty);
    }
    if (items.every((i) => i.difference.isZero())) throw new AppError("NO_DIFFERENCE");
  },
  // The difference found on the day of the count is applied, so goods moved since then stay right.
  post: (c, d) => applyDifferences(c, d, "STOCK_ADJUSTMENT", d.items.map((i: Doc) => ({ materialId: i.materialId, difference: D(i.difference) }))),
  async reverse(c, d) {
    const difference = await reverseMovements(c.tx, { type: "STOCK_ADJUSTMENT", id: d.id, no: d.docNo });
    await reverseJournal(c.tx, "STOCK_ADJUSTMENT", d.id, c.actor, leftover(difference));
  },
};

const count: Handler = {
  include: { items: true },
  summary: (d) => d.countedBy,
  async prepare(c, _h, items) {
    noRepeats(items, "materialId", "equipmentId");
    for (const [n, i] of items.entries()) {
      if (i.materialId) i.systemQty = await systemQuantity(c, i.materialId);
      else {
        if (!["0", "1"].includes(String(Number(i.countedQty)))) throw new AppError("LINE_COUNT_UNIT", { line: n + 1 }, `items.${n}.countedQty`);
        i.systemQty = "1";
      }
    }
  },
  async post(c, d) {
    await applyDifferences(c, d, "STOCK_COUNT", materials(d.items).map((i) => ({ materialId: i.materialId, difference: D(i.countedQty).minus(i.systemQty) })));
    for (const i of machines(d.items)) {
      if (D(i.countedQty).gt(0)) continue;
      const e = await assertStatus(c.tx, i.equipmentId, ["AVAILABLE", "RESERVED", "UNDER_REPAIR", "DAMAGED"]);
      if (e.status === "RESERVED") throw new AppError("EQUIPMENT_STATUS", { code: e.code, status: "@status.RESERVED" });
      await c.tx.equipment.update({ where: { id: e.id }, data: { status: "LOST" } });
    }
  },
  async reverse(c, d) {
    const difference = await reverseMovements(c.tx, { type: "STOCK_COUNT", id: d.id, no: d.docNo });
    for (const i of machines(d.items)) if (D(i.countedQty).isZero()) await c.tx.equipment.updateMany({ where: { id: i.equipmentId, status: "LOST" }, data: { status: "AVAILABLE" } });
    await reverseJournal(c.tx, "STOCK_COUNT", d.id, c.actor, leftover(difference));
  },
};

const transfer: Handler = {
  include: { toLocation: true, items: true },
  summary: (d) => d.toLocation?.binCode,
  async prepare(c, h, items) {
    noRepeats(items, "materialId", "equipmentId");
    for (const [n, i] of items.entries()) {
      const item = i.materialId ? await c.tx.material.findUnique({ where: { id: i.materialId } }) : await c.tx.equipment.findUnique({ where: { id: i.equipmentId } });
      i.fromLocationId = item?.locationId ?? null;
      if (i.fromLocationId === h.toLocationId) throw new AppError("LINE_SAME_PLACE", { line: n + 1 });
    }
  },
  async post(c, d) {
    for (const i of d.items) {
      if (i.materialId) await c.tx.material.update({ where: { id: i.materialId }, data: { locationId: d.toLocationId } });
      else await c.tx.equipment.update({ where: { id: i.equipmentId }, data: { locationId: d.toLocationId } });
    }
  },
};

const opening: Handler = {
  include: { items: { include: { units: true } } },
  amount: (d) => sum(d.items.map((i: Doc) => money(D(i.quantity).times(i.unitCost)))),
  async prepare(c, _h, items) {
    noRepeats(items, "materialId", "equipmentCode");
    for (const [n, i] of items.entries()) {
      if (i.itemType === "EQUIPMENT") {
        await checkUnits(c.tx, i, n + 1);
        if (i.equipmentStatus === "IN_USE" && !i.holder) throw new AppError("LINE_REQUIRED", { line: n + 1, field: "@f.holder" }, `items.${n}.holder`);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } else await assertNoOpening(c, i.materialId, n + 1);
    }
  },
  async post(c, d) {
    const { tx, actor } = c;
    await lockMaterials(tx, d.items.map((i: Doc) => i.materialId));
    let stock = ZERO;
    let assets = ZERO;
    for (const [n, i] of d.items.entries()) {
      const value = money(D(i.quantity).times(i.unitCost));
      if (i.materialId) {
        await assertNoOpening(c, i.materialId, n + 1, d.id);
        await moveStock(tx, { ...ref(d, "OPENING_STOCK"), materialId: i.materialId, movement: "OPENING", quantityIn: i.quantity, value });
        stock = stock.plus(value);
        continue;
      }
      await checkUnits(tx, i, n + 1);
      const units = await registerUnits(tx, { ...(i as Doc), code: i.equipmentCode, status: i.equipmentStatus, quantity: Number(i.quantity) } as never, value, d.docDate, actor);
      await tx.openingStockUnit.createMany({ data: units.map((u) => ({ openingItemId: i.id, equipmentId: u.id })) });
      if (i.equipmentStatus === "IN_USE")
        for (const u of units)
          await tx.equipmentAssignment.create({ data: { assignmentNo: await nextNumber(tx, "ASG", d.docDate), equipmentId: u.id, projectId: i.projectId, issuedTo: i.holder, issueDate: d.docDate, issuedById: actor.id, conditionAtIssue: u.condition } });
      assets = assets.plus(value);
    }
    const total = stock.plus(assets);
    await postJournal(tx, { date: d.docDate, description: `Opening balance ${d.docNo}`, type: "OPENING_STOCK", id: d.id, no: d.docNo, actor, lines: [{ account: ACC.INVENTORY, debit: stock }, { account: ACC.EQUIPMENT, debit: assets }, { account: ACC.OPENING_EQUITY, credit: total }] });
  },
  async reverse(c, d) {
    const difference = await reverseMovements(c.tx, { type: "OPENING_STOCK", id: d.id, no: d.docNo });
    await removeUnits(c, d.items.flatMap((i: Doc) => i.units.map((u: Doc) => u.equipmentId)));
    await reverseJournal(c.tx, "OPENING_STOCK", d.id, c.actor, leftover(difference));
  },
};

/** An opening balance is entered once. Anything later is a receipt or an adjustment. */
async function assertNoOpening(c: Ctx, materialId: string, line: number, except?: string) {
  const old = await c.tx.openingStockItem.findFirst({ where: { materialId, parent: { status: "APPROVED", ...(except && { id: { not: except } }) } }, include: { parent: true } });
  if (old) throw new AppError("LINE_HAS_OPENING", { line, no: old.parent.docNo }, `items.${line - 1}.materialId`);
}

export const inventoryHandlers = { GOODS_RECEIPT: receipt, STOCK_ISSUE: issue, STOCK_RESERVATION: reservation, STOCK_ADJUSTMENT: adjustment, STOCK_COUNT: count, STOCK_TRANSFER: transfer, OPENING_STOCK: opening };
