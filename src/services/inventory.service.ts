import type Decimal from "decimal.js";
import type { DocType, MovementType } from "@/generated/prisma/client";
import { available, D, qty, stockIn, stockOut, ZERO, type Num } from "@/lib/calculations";
import { AppError } from "@/lib/errors";
import type { Tx } from "@/lib/prisma";
import { formatNumber, today, toDate } from "@/lib/utils";
import { nextNumber } from "./numbering.service";

type Ref = { type: DocType; id: string; no: string; date: Date; projectId?: string | null };
type Row = { id: string; quantity_on_hand: Decimal; reserved_quantity: Decimal; average_cost: Decimal; total_value: Decimal };

export async function warehouseId(tx: Tx) {
  const w = await tx.warehouse.findFirst({ orderBy: { createdAt: "asc" }, select: { id: true } });
  if (!w) throw new AppError("NO_WAREHOUSE");
  return w.id;
}

/**
 * The balance row of a material, locked until the transaction ends. Two issues of the same
 * material wait for each other here, so together they can never take more than there is.
 */
async function lockBalance(tx: Tx, materialId: string) {
  const wh = await warehouseId(tx);
  await tx.$executeRaw`INSERT INTO material_balances (id, warehouse_id, material_id, updated_at) VALUES (gen_random_uuid(), ${wh}::uuid, ${materialId}::uuid, now()) ON CONFLICT (warehouse_id, material_id) DO NOTHING`;
  const [r] = await tx.$queryRaw<Row[]>`SELECT id::text, quantity_on_hand, reserved_quantity, average_cost, total_value FROM material_balances WHERE warehouse_id = ${wh}::uuid AND material_id = ${materialId}::uuid FOR UPDATE`;
  return { wh, id: r.id, onHand: D(r.quantity_on_hand), reserved: D(r.reserved_quantity), average: D(r.average_cost), value: D(r.total_value) };
}

/** Locks in one fixed order, so that two documents with the same materials never block each other for good. */
export async function lockMaterials(tx: Tx, ids: (string | null)[]) {
  for (const id of [...new Set(ids.filter((x): x is string => !!x))].sort()) await lockBalance(tx, id);
}

async function shortage(tx: Tx, materialId: string, wanted: Num, free: Decimal) {
  const m = await tx.material.findUniqueOrThrow({ where: { id: materialId }, include: { unit: true } });
  return new AppError("NOT_ENOUGH_STOCK", { code: m.code, name: m.nameKh, wanted: formatNumber(qty(wanted)), available: formatNumber(free), unit: m.unit.symbol }, "items");
}

type Move = Ref & { materialId: string; movement: MovementType; quantityIn?: Num; quantityOut?: Num; /** Value coming in, or the value to take back out for a reversal. */ value?: Num; /** Part of the outgoing quantity that was reserved for this document. */ fromReserved?: Num };

/** The only place that changes how much of a material there is. Returns the value moved. */
export async function moveStock(tx: Tx, m: Move) {
  const b = await lockBalance(tx, m.materialId);
  let after: { onHand: Decimal; value: Decimal; average: Decimal };
  let total: Decimal;
  const quantity = qty(m.quantityIn ?? m.quantityOut ?? 0);
  const held = D(m.fromReserved);
  if (m.quantityIn !== undefined) {
    total = D(m.value);
    after = stockIn(b, quantity, total);
  } else {
    const free = available(b.onHand, b.reserved).plus(held);
    if (quantity.gt(free)) throw await shortage(tx, m.materialId, quantity, free);
    const out = stockOut(b, quantity);
    if (m.value !== undefined && !out.onHand.isZero()) {
      // Takes out what the goods came in for, as far as the remaining value allows.
      const taken = D(m.value).gt(b.value) ? b.value : D(m.value);
      out.value = b.value.minus(taken);
      out.out = taken;
      out.average = out.value.div(out.onHand).toDecimalPlaces(6);
    }
    total = out.out;
    after = out;
  }
  await tx.materialBalance.update({ where: { id: b.id }, data: { quantityOnHand: after.onHand, reservedQuantity: b.reserved.minus(held), totalValue: after.value, averageCost: after.average } });
  const unitCost = quantity.isZero() ? ZERO : total.div(quantity).toDecimalPlaces(6);
  await tx.stockMovement.create({
    data: {
      movementNo: await nextNumber(tx, "MV", m.date), movementDate: m.date, movementType: m.movement, referenceType: m.type, referenceId: m.id, referenceNo: m.no, materialId: m.materialId, warehouseId: b.wh, projectId: m.projectId,
      quantityIn: m.quantityIn === undefined ? 0 : quantity, quantityOut: m.quantityIn === undefined ? quantity : 0, unitCost, totalCost: total, balanceAfter: after.onHand,
    },
  });
  return { total, unitCost };
}

/** Sets stock aside (positive) or gives it back (negative). Stock on hand does not change. */
export async function reserve(tx: Tx, materialId: string, quantity: Num) {
  const b = await lockBalance(tx, materialId);
  const free = available(b.onHand, b.reserved);
  if (D(quantity).gt(free)) throw await shortage(tx, materialId, quantity, free);
  await tx.materialBalance.update({ where: { id: b.id }, data: { reservedQuantity: b.reserved.plus(quantity) } });
}

export async function availableNow(tx: Tx, materialId: string) {
  const b = await tx.materialBalance.findFirst({ where: { materialId } });
  return b ? available(b.quantityOnHand, b.reservedQuantity) : ZERO;
}

export async function assertAvailable(tx: Tx, lines: { materialId: string; quantity: Num }[], held: (materialId: string) => Decimal = () => ZERO) {
  const need = new Map<string, Decimal>();
  for (const l of lines) need.set(l.materialId, (need.get(l.materialId) ?? ZERO).plus(l.quantity));
  for (const [id, wanted] of need) {
    const free = (await availableNow(tx, id)).plus(held(id));
    if (wanted.gt(free)) throw await shortage(tx, id, wanted, free);
  }
}

/**
 * Puts back every stock movement of a document. Goods that have since been mixed with others
 * may leave at a slightly different value; the difference is returned for the journal.
 */
export async function reverseMovements(tx: Tx, ref: { type: DocType; id: string; no: string }) {
  const moves = await tx.stockMovement.findMany({ where: { referenceType: ref.type, referenceId: ref.id, movementType: { not: "REVERSAL" } }, orderBy: { materialId: "asc" } });
  let difference = ZERO;
  for (const m of moves) {
    const base = { ...ref, date: toDate(today()), movement: "REVERSAL" as const, materialId: m.materialId, projectId: m.projectId, value: m.totalCost };
    if (D(m.quantityOut).gt(0)) await moveStock(tx, { ...base, quantityIn: m.quantityOut });
    else {
      const { total } = await moveStock(tx, { ...base, quantityOut: m.quantityIn });
      difference = difference.plus(m.totalCost).minus(total);
    }
  }
  return difference;
}

/** Gives back whatever a reservation still holds. */
export async function releaseReservation(tx: Tx, id: string, status: "CANCELLED" | "EXPIRED" | "FULFILLED") {
  const r = await tx.stockReservation.findUniqueOrThrow({ where: { id }, include: { items: true } });
  if (r.status === "APPROVED" || r.status === "PARTIALLY_ISSUED") {
    await lockMaterials(tx, r.items.map((i) => i.materialId));
    for (const i of r.items) {
      const left = D(i.approvedQty).minus(i.issuedQty);
      if (left.lte(0)) continue;
      if (i.materialId) await reserve(tx, i.materialId, left.neg());
      if (i.equipmentId) await tx.equipment.updateMany({ where: { id: i.equipmentId, status: "RESERVED" }, data: { status: "AVAILABLE", currentProjectId: null } });
    }
  }
  await tx.stockReservation.update({ where: { id }, data: { status } });
}

export async function expireReservations(tx: Tx) {
  const old = await tx.$queryRaw<{ id: string }[]>`SELECT id::text FROM stock_reservations WHERE status IN ('APPROVED','PARTIALLY_ISSUED') AND expiry_date < ${toDate(today())}::date FOR UPDATE SKIP LOCKED`;
  for (const { id } of old) await releaseReservation(tx, id, "EXPIRED");
  return old.length;
}
