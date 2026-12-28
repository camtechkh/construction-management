import { beforeEach, afterEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { closePeriod, reconcile, runDepreciation } from "@/services/accounting.service";
import { cancelDocument, reverseDocument, saveDocument } from "@/services/approval.service";
import { saveMaster } from "@/services/edit-request.service";
import { expireReservations } from "@/services/inventory.service";
import { addDays, toDate, today } from "@/lib/utils";
import { admin, approve, approved, fails, id, ledger, material, pending, project, reject, reset, run, staff, stock, supplier } from "./helpers";

beforeEach(reset);
// Whatever a test did, the details and the general ledger must agree to the cent.
afterEach(async () => {
  const r = await run(reconcile);
  expect(r.rows.filter((x) => !x.ok)).toEqual([]);
});

const receive = async (materialId: string, quantity: number, unitCost: number, more = {}) => approved("GOODS_RECEIPT", { supplierId: (await prisma.supplier.findFirst())?.id ?? (await supplier()).id, ...more }, [{ itemType: "MATERIAL", materialId, quantity: String(quantity), unitCost: String(unitCost) }]);
const issueLine = (materialId: string, quantity: number) => ({ itemType: "MATERIAL", materialId, quantity: String(quantity) });
async function machine(price = "150") {
  const o = await approved("OPENING_STOCK", {}, [{ itemType: "EQUIPMENT", nameKh: "ស្វាន", nameEn: "Drill", categoryId: await id.category("EQUIPMENT"), quantity: "1", unitCost: price }]);
  return (await prisma.openingStockUnit.findFirstOrThrow({ where: { openingItem: { parentId: o.id } }, include: { equipment: true } })).equipment;
}
const lend = async (equipmentId: string) => {
  await approved("STOCK_ISSUE", { site: "Site", receiverName: "Dara" }, [{ itemType: "EQUIPMENT", equipmentId }]);
  return prisma.equipmentAssignment.findFirstOrThrow({ where: { equipmentId, status: "ACTIVE" } });
};
const status = async (equipmentId: string) => (await prisma.equipment.findUniqueOrThrow({ where: { id: equipmentId } })).status;

describe("the 15 test cases of the blueprint", () => {
  it("1. receiving 100 bags raises stock only after approval", async () => {
    const m = await material();
    const s = await supplier();
    const p = await pending("GOODS_RECEIPT", { supplierId: s.id }, [{ itemType: "MATERIAL", materialId: m.id, quantity: "100", unitCost: "5" }]);
    expect((await stock(m.id)).onHand).toBe(0);
    expect(await ledger("1300")).toBe(0);
    await approve(p.approval.id);
    expect(await stock(m.id)).toMatchObject({ onHand: 100, value: 500, average: 5 });
    await fails(approve(p.approval.id), "ALREADY_DECIDED");
    expect((await stock(m.id)).onHand).toBe(100);
  });

  it("2. issuing 20 lowers stock by 20 after approval, and a rejection changes nothing", async () => {
    const m = await material();
    const pr = await project();
    await receive(m.id, 100, 5);
    const no = await pending("STOCK_ISSUE", { projectId: pr.id, receiverName: "Dara" }, [issueLine(m.id, 20)]);
    await reject(no.approval.id);
    expect((await stock(m.id)).onHand).toBe(100);
    await approved("STOCK_ISSUE", { projectId: pr.id, receiverName: "Dara" }, [issueLine(m.id, 20)]);
    expect((await stock(m.id)).onHand).toBe(80);
  });

  it("3. issuing 200 of 100 is refused, also when two requests together ask too much at the same moment", async () => {
    const m = await material();
    await receive(m.id, 100, 5);
    await fails(pending("STOCK_ISSUE", { site: "S", receiverName: "D" }, [issueLine(m.id, 200)]), "NOT_ENOUGH_STOCK");
    const a = await pending("STOCK_ISSUE", { site: "S", receiverName: "D" }, [issueLine(m.id, 60)]);
    const b = await pending("STOCK_ISSUE", { site: "S", receiverName: "D" }, [issueLine(m.id, 60)]);
    const results = await Promise.allSettled([approve(a.approval.id), approve(b.approval.id)]);
    expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect((await stock(m.id)).onHand).toBe(40);
  });

  it("4. reserving 30 lowers what is available by 30, and expiry or cancelling gives it back", async () => {
    const m = await material();
    const pr = await project();
    await receive(m.id, 100, 5);
    const r = await approved("STOCK_RESERVATION", { projectId: pr.id }, [issueLine(m.id, 30)]);
    expect(await stock(m.id)).toMatchObject({ onHand: 100, reserved: 30 });
    await fails(pending("STOCK_ISSUE", { projectId: pr.id, receiverName: "D" }, [issueLine(m.id, 80)]), "NOT_ENOUGH_STOCK");
    await fails(pending("STOCK_RESERVATION", { projectId: pr.id }, [issueLine(m.id, 71)]), "NOT_ENOUGH_STOCK");
    await approved("STOCK_ISSUE", { projectId: pr.id, receiverName: "D", reservationId: r.id }, [issueLine(m.id, 10)]);
    expect(await stock(m.id)).toMatchObject({ onHand: 90, reserved: 20 });
    expect((await prisma.stockReservation.findUniqueOrThrow({ where: { id: r.id } })).status).toBe("PARTIALLY_ISSUED");
    await run((tx) => cancelDocument(tx, "STOCK_RESERVATION", r.id, "done", admin));
    expect(await stock(m.id)).toMatchObject({ onHand: 90, reserved: 0 });
    const e = await approved("STOCK_RESERVATION", { projectId: pr.id, expiryDate: today() }, [issueLine(m.id, 5)]);
    await prisma.stockReservation.update({ where: { id: e.id }, data: { expiryDate: toDate(addDays(today(), -1)) } });
    expect(await run(expireReservations)).toBe(1);
    expect((await stock(m.id)).reserved).toBe(0);
  });

  it("5-7. a machine goes out, comes back good or damaged, and is repaired", async () => {
    const e = await machine();
    const a = await lend(e.id);
    expect(await status(e.id)).toBe("IN_USE");
    await fails(pending("STOCK_ISSUE", { site: "S", receiverName: "D" }, [{ itemType: "EQUIPMENT", equipmentId: e.id }]), "EQUIPMENT_STATUS");
    const back = await pending("EQUIPMENT_RETURN", { receivedBy: "Sok" }, [{ assignmentId: a.id, conditionAfter: "GOOD" }]);
    expect(await status(e.id)).toBe("IN_USE");
    await approve(back.approval.id);
    expect(await status(e.id)).toBe("AVAILABLE");
    const b = await lend(e.id);
    await approved("EQUIPMENT_RETURN", { receivedBy: "Sok" }, [{ assignmentId: b.id, conditionAfter: "DAMAGED", damageDescription: "Broken switch" }]);
    expect(await status(e.id)).toBe("UNDER_REPAIR");
    const job = await prisma.equipmentMaintenance.findFirstOrThrow({ where: { equipmentId: e.id } });
    const s = await supplier();
    await run((tx) => saveDocument(tx, { type: "MAINTENANCE", id: job.id, header: { equipmentId: e.id, docDate: today(), maintenanceType: "REPAIR", problem: "Broken switch", repairEnd: today(), laborCost: "10", partsCost: "5.50", supplierId: s.id, result: "REPAIRED" } }, admin));
    const { submitDocument } = await import("@/services/approval.service");
    const ap = await run((tx) => submitDocument(tx, "MAINTENANCE", job.id, admin));
    await fails(approve(ap.id), "OVERRIDE_REASON");
    await approve(ap.id, { override: true, comment: "Only one manager" });
    expect(await status(e.id)).toBe("AVAILABLE");
    expect(await ledger("5100")).toBe(15.5);
    expect((await prisma.approvalHistory.findMany({ where: { approvalId: ap.id }, orderBy: { actionDate: "asc" } })).map((h) => h.action)).toEqual(["SUBMITTED", "OVERRIDE_APPROVED"]);
    expect(await prisma.equipmentAssignment.count({ where: { equipmentId: e.id } })).toBe(2);
  });

  it("8-9. a change by staff needs a request, and a rejected request changes nothing", async () => {
    const m = await material();
    const values = { code: m.code, nameKh: "New", nameEn: "New", categoryId: m.categoryId, unitId: m.unitId, minStock: "0", reorderLevel: "0", salePrice: "0", status: "ACTIVE" };
    await fails(run((tx) => saveMaster(tx, { key: "material", id: m.id, values }, staff)), "REASON_NEEDED");
    const r = await run((tx) => saveMaster(tx, { key: "material", id: m.id, values, reason: "Typing mistake" }, staff));
    expect(r.requested).toBe(true);
    const name = async () => (await prisma.material.findUniqueOrThrow({ where: { id: m.id } })).nameEn;
    expect(await name()).toBe("Cement");
    await reject((await prisma.approvalRequest.findFirstOrThrow({ where: { referenceType: "EDIT_REQUEST" } })).id);
    expect(await name()).toBe("Cement");
    await run((tx) => saveMaster(tx, { key: "material", id: m.id, values, reason: "Typing mistake" }, staff));
    await approve((await prisma.approvalRequest.findFirstOrThrow({ where: { referenceType: "EDIT_REQUEST", status: "PENDING" } })).id);
    expect(await name()).toBe("New");
  });

  it("10-11. buying $500 on credit is owed, and paying $200 leaves $300", async () => {
    const m = await material();
    await receive(m.id, 100, 5);
    expect(await ledger("2100")).toBe(-500);
    const inv = await prisma.supplierInvoice.findFirstOrThrow();
    const pay = (amount: string) => pending("SUPPLIER_PAYMENT", { supplierInvoiceId: inv.id, cashAccountId: "", amount, paymentMethod: "CASH" }, undefined, admin);
    await fails(pay("200"), "REQUIRED");
    const cashAccountId = await id.bank();
    const p = await pending("SUPPLIER_PAYMENT", { supplierInvoiceId: inv.id, cashAccountId, amount: "200", paymentMethod: "CASH" }, undefined, admin);
    await approve(p.approval.id, { override: true, comment: "ok" });
    expect(Number((await prisma.supplierInvoice.findFirstOrThrow()).balance)).toBe(300);
    expect(await ledger("2100")).toBe(-300);
    expect(await ledger("1200")).toBe(-200);
    await fails(pending("SUPPLIER_PAYMENT", { supplierInvoiceId: inv.id, cashAccountId, amount: "300.01", paymentMethod: "CASH" }, undefined, admin), "OVERPAID");
    await fails(pending("SUPPLIER_PAYMENT", { supplierInvoiceId: inv.id, cashAccountId, amount: "10", paymentMethod: "CASH" }), "FORBIDDEN");
  });

  it("12. issuing materials worth $100 posts stock and project cost", async () => {
    const m = await material();
    const pr = await project();
    await receive(m.id, 100, 5);
    await approved("STOCK_ISSUE", { projectId: pr.id, receiverName: "D" }, [issueLine(m.id, 20)]);
    expect(await ledger("5000")).toBe(100);
    expect(await ledger("1300")).toBe(400);
    expect(Number((await prisma.projectMaterialUsage.findFirstOrThrow()).totalCost)).toBe(100);
  });

  it("13. a journal that does not balance is refused, by the program and by the database", async () => {
    const line = async (code: string, debit: string, credit: string) => ({ accountId: await id.account(code), debit, credit, currency: "USD" });
    await fails(pending("JOURNAL_ENTRY", { description: "x" }, [await line("5300", "10", "0"), await line("1100", "0", "9")], admin), "JOURNAL_UNBALANCED_BY");
    const p = await pending("JOURNAL_ENTRY", { description: "x" }, [await line("5300", "10", "0"), await line("1100", "0", "10")], admin);
    await approve(p.approval.id, { override: true, comment: "ok" });
    const e = await prisma.journalEntry.findFirstOrThrow({ include: { items: true } });
    expect(e.status).toBe("POSTED");
    await expect(prisma.journalLine.update({ where: { id: e.items[0].id }, data: { baseDebit: 99 } })).rejects.toThrow(/JOURNAL_POSTED/);
    await expect(prisma.journalEntry.delete({ where: { id: e.id } })).rejects.toThrow(/JOURNAL_POSTED/);
    await expect(prisma.journalEntry.create({ data: { docNo: "BAD", docDate: new Date(), description: "x", referenceType: "JOURNAL_ENTRY", referenceId: e.id, fiscalPeriodId: e.fiscalPeriodId, status: "POSTED", createdById: admin.id, items: { create: [{ accountId: await id.account("1100"), baseDebit: 5, debit: 5 }] } } })).rejects.toThrow();
    await run((tx) => reverseDocument(tx, "JOURNAL_ENTRY", e.id, "wrong", admin));
    expect(await ledger("5300")).toBe(0);
  });
});

describe("more rules", () => {
  it("averages costs, empties to exactly zero and reverses", async () => {
    const m = await material();
    await receive(m.id, 3, 3.33);
    const second = await receive(m.id, 7, 1.11);
    await approved("STOCK_ISSUE", { site: "S", receiverName: "D" }, [issueLine(m.id, 4)]);
    await run((tx) => reverseDocument(tx, "GOODS_RECEIPT", second.id, "wrong delivery", admin)).then(() => expect.unreachable(), () => {});
    const out = await approved("STOCK_ISSUE", { site: "S", receiverName: "D" }, [issueLine(m.id, 6)]);
    expect(await stock(m.id)).toMatchObject({ onHand: 0, value: 0 });
    await run((tx) => reverseDocument(tx, "STOCK_ISSUE", out.id, "wrong", admin));
    expect((await stock(m.id)).onHand).toBe(6);
    await fails(run((tx) => reverseDocument(tx, "STOCK_ISSUE", out.id, "again", admin)), "NOT_REVERSIBLE");
  });

  it("receives an order in parts, machines one by one, in riel, and returns goods", async () => {
    const m = await material();
    const s = await supplier();
    const po = await approved("PURCHASE_ORDER", { supplierId: s.id, currency: "KHR", exchangeRate: "4000" }, [
      { itemType: "MATERIAL", materialId: m.id, quantity: "10", unitCost: "4000" },
      { itemType: "EQUIPMENT", nameKh: "ម៉ាស៊ីន", nameEn: "Pump", categoryId: await id.category("EQUIPMENT"), quantity: "3", unitCost: "400000" },
    ]);
    const lines = await prisma.purchaseOrderItem.findMany({ where: { parentId: po.id } });
    const [mat, eq] = [lines.find((l) => l.materialId)!, lines.find((l) => !l.materialId)!];
    const header = { supplierId: s.id, purchaseOrderId: po.id, currency: "KHR", exchangeRate: "4000" };
    const gl = { itemType: "MATERIAL", materialId: m.id, unitCost: "4000", purchaseOrderItemId: mat.id };
    const first = await approved("GOODS_RECEIPT", header, [{ ...gl, quantity: "4" }, { itemType: "EQUIPMENT", nameKh: "ម៉ាស៊ីន", nameEn: "Pump", categoryId: eq.categoryId, quantity: "3", unitCost: "400000", purchaseOrderItemId: eq.id, serialNumbers: "A1, A2, A3" }]);
    expect((await prisma.purchaseOrder.findUniqueOrThrow({ where: { id: po.id } })).status).toBe("PARTIALLY_RECEIVED");
    expect((await prisma.equipment.findMany({ orderBy: { code: "asc" } })).map((e) => `${e.code} ${e.serialNumber} ${e.purchasePrice}`)).toEqual(["EQ-00001 A1 100", "EQ-00002 A2 100", "EQ-00003 A3 100"]);
    await fails(pending("GOODS_RECEIPT", header, [{ ...gl, quantity: "7" }]), "LINE_OVER_ORDER");
    await approved("GOODS_RECEIPT", header, [{ ...gl, quantity: "6" }]);
    expect((await prisma.purchaseOrder.findUniqueOrThrow({ where: { id: po.id } })).status).toBe("RECEIVED");
    expect(await ledger("2100")).toBe(-310);
    const items = await prisma.goodsReceiptItem.findMany({ where: { parentId: first.id }, include: { units: true } });
    const unit = items.find((i) => !i.materialId)!;
    await approved("PURCHASE_RETURN", { receiptId: first.id, reason: "Faulty" }, [
      { itemType: "MATERIAL", receiptItemId: items.find((i) => i.materialId)!.id, materialId: m.id, quantity: "2" },
      { itemType: "EQUIPMENT", receiptItemId: unit.id, equipmentId: unit.units[0].equipmentId },
    ]);
    expect(await ledger("2100")).toBe(-208);
    expect((await stock(m.id)).onHand).toBe(8);
  });

  it("sells on credit, takes the money and keeps the profit right", async () => {
    const m = await material();
    await receive(m.id, 100, 5);
    const customer = await prisma.customer.create({ data: { code: "C1", name: "Buyer" } });
    const inv = await approved("CUSTOMER_INVOICE", { customerId: customer.id, discount: "10", tax: "9" }, [{ materialId: m.id, quantity: "10", unitPrice: "8" }, { description: "Delivery", quantity: "1", unitPrice: "20" }]);
    expect((await stock(m.id)).onHand).toBe(90);
    expect([await ledger("4100"), await ledger("5500"), await ledger("1250"), await ledger("2200")]).toEqual([-90, 50, 99, -9]);
    await approved("CUSTOMER_PAYMENT", { receivableId: inv.id, cashAccountId: await id.bank(), amount: "99", paymentMethod: "CASH" });
    expect((await prisma.customerReceivable.findFirstOrThrow()).paymentStatus).toBe("PAID");
    await fails(run((tx) => reverseDocument(tx, "CUSTOMER_INVOICE", inv.id, "x", admin)), "HAS_PAYMENTS");
  });

  it("adjusts and counts, depreciates once, disposes and closes the month", async () => {
    const m = await material();
    await receive(m.id, 100, 5);
    await approved("STOCK_ADJUSTMENT", { reason: "Wet" }, [{ materialId: m.id, physicalQty: "95" }]);
    expect(await stock(m.id)).toMatchObject({ onHand: 95, value: 475 });
    const e = await machine("600");
    const lost = await machine("100");
    await approved("STOCK_COUNT", { countedBy: "Sok" }, [{ itemType: "MATERIAL", materialId: m.id, countedQty: "96" }, { itemType: "EQUIPMENT", equipmentId: lost.id, countedQty: "0" }]);
    expect((await stock(m.id)).onHand).toBe(96);
    expect(await status(lost.id)).toBe("LOST");
    const period = await prisma.accountingPeriod.findFirstOrThrow({ where: { startDate: { lte: toDate(today()) }, endDate: { gte: toDate(today()) } } });
    await run((tx) => runDepreciation(tx, period.id, admin));
    expect(await ledger("6000")).toBeCloseTo(11.67);
    await fails(run((tx) => runDepreciation(tx, period.id, admin)), "NOTHING_TO_DEPRECIATE");
    const p = await pending("ASSET_DISPOSAL", { equipmentId: e.id, reason: "Old", proceeds: "500", cashAccountId: await id.bank() }, undefined, admin);
    await fails(run((tx) => closePeriod(tx, period.id, admin)), "PENDING_IN_PERIOD");
    await approve(p.approval.id, { override: true, comment: "ok" });
    expect(await status(e.id)).toBe("RETIRED");
    expect(await ledger("5600")).toBe(90);
    await run((tx) => closePeriod(tx, period.id, admin));
    const late = await pending("STOCK_ISSUE", { site: "S", receiverName: "D" }, [issueLine(m.id, 1)]);
    await fails(approve(late.approval.id), "PERIOD_CLOSED");
    expect((await stock(m.id)).onHand).toBe(96);
  });

  it("does not let staff approve, or enter a second opening balance", async () => {
    const m = await material();
    const line = [{ itemType: "MATERIAL", materialId: m.id, quantity: "500", unitCost: "5" }];
    const p = await pending("OPENING_STOCK", {}, line);
    const { decide } = await import("@/services/approval.service");
    await fails(run((tx) => decide(tx, { approvalId: p.approval.id, approve: true }, staff)), "FORBIDDEN");
    await approve(p.approval.id);
    expect(await ledger("3100")).toBe(-2500);
    expect(await ledger("2100")).toBe(0);
    await fails(pending("OPENING_STOCK", {}, line), "LINE_HAS_OPENING");
  });
});
