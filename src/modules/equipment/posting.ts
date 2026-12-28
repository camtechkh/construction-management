import { D, money, toBase } from "@/lib/calculations";
import { AppError } from "@/lib/errors";
import { ACC, addSupplierInvoice, cancelSupplierInvoice, cashLedgerAccount, postJournal, removeFixedAsset, reverseJournal } from "@/services/accounting.service";
import { assertStatus, lockEquipment } from "@/services/equipment.service";
import { nextNumber } from "@/services/numbering.service";
import type { Ctx, Doc, Handler } from "../handler";
import { noRepeats } from "../inventory/posting";

const names = (text: string | null) => (text ?? "").split(",").map((x) => x.trim()).filter(Boolean);

async function activeAssignment(c: Ctx, id: string, line: number) {
  await c.tx.$queryRaw`SELECT id::text FROM equipment_assignments WHERE id = ${id}::uuid FOR UPDATE`;
  const a = await c.tx.equipmentAssignment.findUnique({ where: { id }, include: { equipment: true, accessoryMovements: { include: { accessory: true } } } });
  if (!a || a.status !== "ACTIVE") throw new AppError("LINE_NOT_ON_LOAN", { line }, `items.${line - 1}.assignmentId`);
  return a;
}

const equipmentReturn: Handler = {
  include: { items: { include: { equipment: true } } },
  summary: (d) => d.items.map((i: Doc) => i.equipment.code).join(", ").slice(0, 200),
  async prepare(c, h, items) {
    noRepeats(items, "assignmentId");
    for (const [n, i] of items.entries()) {
      const a = await activeAssignment(c, i.assignmentId, n + 1);
      if (h.docDate < a.issueDate) throw new AppError("DATE_ORDER", { field: "@f.returnDate" }, "docDate");
      const waiting = await c.tx.equipmentReturnItem.findFirst({ where: { assignmentId: a.id, parent: { status: "PENDING" } }, include: { parent: true } });
      if (waiting) throw new AppError("LINE_RETURN_WAITING", { line: n + 1, no: waiting.parent.docNo });
      i.equipmentId = a.equipmentId;
      i.conditionBefore = a.conditionAtIssue;
      if (i.conditionAfter === "DAMAGED") i.repairRequired = true;
    }
  },
  async post(c, d) {
    for (const [n, i] of d.items.entries()) {
      const a = await activeAssignment(c, i.assignmentId, n + 1);
      await lockEquipment(c.tx, a.equipmentId);
      const lost = i.conditionAfter === "LOST";
      const missing = names(i.missingAccessories);
      for (const m of a.accessoryMovements) {
        const gone = lost || missing.includes(m.accessory.accessoryName);
        await c.tx.equipmentAccessoryMovement.update({ where: { id: m.id }, data: { quantityReturned: gone ? 0 : m.quantityIssued, missingQuantity: gone ? m.quantityIssued : 0 } });
        if (gone) await c.tx.equipmentAccessory.update({ where: { id: m.accessoryId }, data: { status: "INACTIVE" } });
      }
      await c.tx.equipmentAssignment.update({ where: { id: a.id }, data: { status: lost ? "LOST" : "RETURNED", actualReturnDate: d.docDate } });
      await c.tx.equipment.update({ where: { id: a.equipmentId }, data: { status: lost ? "LOST" : i.repairRequired ? "UNDER_REPAIR" : "AVAILABLE", condition: i.conditionAfter, currentHolder: null, currentProjectId: null } });
      if (!lost && i.repairRequired)
        await c.tx.equipmentMaintenance.create({
          data: { docNo: await nextNumber(c.tx, "MNT", d.docDate), docDate: d.docDate, status: "DRAFT", equipmentId: a.equipmentId, projectId: a.projectId, maintenanceType: "REPAIR", problem: i.damageDescription || `${d.docNo}`, createdById: d.createdById },
        });
    }
  },
};

const maintenance: Handler = {
  include: { equipment: true, project: true, supplier: true },
  summary: (d) => `${d.equipment.code} ${d.equipment.nameKh}`,
  amount: (d) => d.repairCost,
  async prepare(c, h) {
    h.repairCost = money(D(h.laborCost).plus(D(h.partsCost)));
    if (h.repairStart && h.repairEnd && h.repairEnd < h.repairStart) throw new AppError("DATE_ORDER", { field: "@f.repairEnd" }, "repairEnd");
    if (h.cashAccountId) await cashLedgerAccount(c.tx, h.cashAccountId, "USD");
    const other = await c.tx.equipmentMaintenance.findFirst({ where: { equipmentId: h.equipmentId, status: { in: ["DRAFT", "PENDING"] }, ...(h.id && { id: { not: h.id } }) } });
    if (other) throw new AppError("REPAIR_OPEN", { no: other.docNo }, "equipmentId");
    await assertStatus(c.tx, h.equipmentId, ["AVAILABLE", "DAMAGED", "UNDER_REPAIR"]);
  },
  /** A machine reported for repair cannot be issued from that moment on. */
  async created(c, d) {
    await c.tx.equipment.update({ where: { id: d.equipmentId }, data: { status: "UNDER_REPAIR" } });
  },
  async submit(_c, d) {
    if (!d.repairEnd) throw new AppError("REQUIRED", { field: "@f.repairEnd" }, "repairEnd");
    if (!d.result) throw new AppError("REQUIRED", { field: "@f.result" }, "result");
    if (D(d.repairCost).gt(0) && !d.cashAccountId && !d.supplierId) throw new AppError("PAY_FROM", {}, "cashAccountId");
  },
  async post(c, d) {
    const total = D(d.repairCost);
    const day = d.repairEnd as Date;
    await assertStatus(c.tx, d.equipmentId, ["UNDER_REPAIR"]);
    await c.tx.equipment.update({ where: { id: d.equipmentId }, data: d.result === "REPAIRED" ? { status: "AVAILABLE", condition: "GOOD" } : { status: "DAMAGED", condition: "DAMAGED" } });
    if (total.isZero()) return;
    await postJournal(c.tx, {
      date: day, description: `Maintenance ${d.docNo} - ${d.equipment.code}`, type: "MAINTENANCE", id: d.id, no: d.docNo, actor: c.actor,
      lines: [{ account: ACC.REPAIR, debit: total, projectId: d.projectId }, d.cashAccountId ? { accountId: await cashLedgerAccount(c.tx, d.cashAccountId, "USD"), credit: total } : { account: ACC.PAYABLE, credit: total }],
    });
    if (!d.cashAccountId) await addSupplierInvoice(c.tx, { supplierId: d.supplierId, type: "MAINTENANCE", id: d.id, no: d.docNo, date: day, total });
    if (d.projectId) await c.tx.projectExpense.create({ data: { projectId: d.projectId, expenseType: "MAINTENANCE", description: `${d.equipment.code} ${d.problem}`.slice(0, 200), amount: total, expenseDate: day, sourceType: "MAINTENANCE", sourceId: d.id } });
  },
  /** Only the cost is undone: the repair itself did happen. */
  async reverse(c, d) {
    await cancelSupplierInvoice(c.tx, "MAINTENANCE", d.id);
    await c.tx.projectExpense.deleteMany({ where: { sourceType: "MAINTENANCE", sourceId: d.id } });
    await reverseJournal(c.tx, "MAINTENANCE", d.id, c.actor);
  },
  async cancel(c, d) {
    await c.tx.equipment.updateMany({ where: { id: d.equipmentId, status: "UNDER_REPAIR" }, data: { status: d.equipment.condition === "DAMAGED" ? "DAMAGED" : "AVAILABLE" } });
  },
};

const disposal: Handler = {
  include: { equipment: true },
  summary: (d) => `${d.equipment.code} ${d.equipment.nameKh}`,
  amount: (d) => d.proceeds,
  async prepare(c, h) {
    await assertStatus(c.tx, h.equipmentId, ["AVAILABLE", "DAMAGED", "UNDER_REPAIR", "LOST"]);
    if (D(h.proceeds).gt(0) && !h.cashAccountId) throw new AppError("REQUIRED", { field: "@f.cashAccountId" }, "cashAccountId");
  },
  async post(c, d) {
    await assertStatus(c.tx, d.equipmentId, ["AVAILABLE", "DAMAGED", "UNDER_REPAIR", "LOST"]);
    const received = toBase(d.proceeds, "USD", 1);
    const lines = await removeFixedAsset(c.tx, d.equipmentId, received);
    if (received.gt(0)) lines.push({ accountId: await cashLedgerAccount(c.tx, d.cashAccountId, "USD"), debit: received });
    await postJournal(c.tx, { date: d.docDate, description: `Disposal ${d.docNo} - ${d.equipment.code}`, type: "ASSET_DISPOSAL", id: d.id, no: d.docNo, actor: c.actor, lines });
    if (d.equipment.status !== "LOST") await c.tx.equipment.update({ where: { id: d.equipmentId }, data: { status: "RETIRED" } });
  },
};

export const equipmentHandlers = { EQUIPMENT_RETURN: equipmentReturn, MAINTENANCE: maintenance, ASSET_DISPOSAL: disposal };
