import { AppError } from "@/lib/errors";
import { prisma, transaction, type Tx } from "@/lib/prisma";
import { getSettings, setSettings } from "@/lib/settings";
import { addDays, today, toDate } from "@/lib/utils";
import type { DocKey } from "@/types/defs";
import { decide, saveDocument, submitDocument, type User } from "./approval.service";
import { audit } from "./audit.service";
import { backupNow } from "./backup.service";

// code, Khmer, English, category, unit, brand, minimum, sale price, opening quantity, cost, picture
const MATERIALS: [string, string, string, string, string, number, number, number, number, string][] = [
  ["ស៊ីម៉ងត៍ K-Cement 50kg", "K-Cement 50kg", "Cement & Concrete", "bag", "K-Cement", 100, 6.5, 500, 5, "cement"],
  ["ដែកសរសៃ DB12", "Rebar DB12", "Steel", "bar", "NSMP", 200, 9.5, 800, 7.2, "rebar"],
  ["ដែកសរសៃ DB16", "Rebar DB16", "Steel", "bar", "NSMP", 150, 16, 300, 12.8, "rebar"],
  ["ខ្សាច់លាន", "River Sand", "Sand & Stone", "m³", "", 30, 14, 90, 10, "sand"],
  ["ឥដ្ឋក្រហម", "Red Brick", "Bricks & Tiles", "pcs", "", 5000, 0.08, 20000, 0.055, "brick"],
  ["ក្បឿងការ៉ូ 60x60", "Floor Tile 60x60", "Bricks & Tiles", "box", "Prime", 60, 12, 40, 9, "tile"],
  ["ថ្នាំលាបខាងក្រៅ 18L", "Exterior Paint 18L", "Paint", "can", "TOA", 20, 62, 100, 48, "paint"],
  ["បំពង់ PVC 4 អ៊ីញ", "PVC Pipe 4in", "Plumbing", "bar", "SCG", 50, 7.5, 180, 5.4, "pipe"],
  ["ខ្សែភ្លើង THW 2.5", "Electric Wire THW 2.5", "Electrical", "roll", "Thai Yazaki", 15, 38, 45, 29, "wire"],
  ["ដែកគោល 3 អ៊ីញ", "Nails 3in", "Steel", "kg", "", 40, 1.6, 30, 1.1, "nail"],
  ["ស័ង្កសីដំបូល", "Roof Sheet", "Other Materials", "sheet", "", 80, 11, 260, 8.3, "roof"],
];
// Khmer, English, category, brand, model, how many, price each, picture
const MACHINES: [string, string, string, string, string, number, number, string][] = [
  ["ស្វានដៃ Bosch", "Bosch Drill", "Power Tools", "Bosch", "GSB 13 RE", 3, 150, "drill"],
  ["ម៉ាស៊ីនកាត់ Makita", "Makita Grinder", "Power Tools", "Makita", "GA4030", 2, 120, "grinder"],
  ["ម៉ាស៊ីនភ្លើង 5kW", "Generator 5kW", "Generators", "Honda", "EP6500", 2, 800, "generator"],
  ["ម៉ាស៊ីនលាយបេតុង", "Concrete Mixer", "Heavy Machinery", "Jumbo", "350L", 1, 950, "mixer"],
  ["ម៉ាស៊ីនបុកដី", "Plate Compactor", "Heavy Machinery", "Mikasa", "MVC-88", 1, 1100, "compactor"],
  ["ម៉ាស៊ីនបូមទឹក 3 អ៊ីញ", "Water Pump 3in", "Pumps", "Honda", "WB30", 2, 260, "pump"],
];

export async function isEmpty() {
  const counts = await Promise.all([prisma.material.count(), prisma.equipment.count(), prisma.supplier.count(), prisma.customer.count(), prisma.project.count(), prisma.journalEntry.count(), prisma.approvalRequest.count()]);
  return counts.every((n) => n === 0);
}

/** Three months of a small building firm, entered through the same approvals as real work, so every list and report has something in it. */
export async function insertSample(user: User) {
  if (!(await isEmpty())) throw new AppError("SAMPLE_NOT_EMPTY");
  const day = (back: number) => addDays(today(), -back);
  await transaction((tx) => setSettings(tx, { sampleData: true }));

  const save = (type: DocKey, back: number, header: object, items?: object[], approve = true) =>
    transaction(async (tx) => {
      const doc = await saveDocument(tx, { type, header: { docDate: day(back), currency: "USD", ...header }, items }, user);
      const approval = await submitDocument(tx, type, doc.id, user);
      if (approve) await decide(tx, { approvalId: approval.id, approve: true, override: true, comment: "ទិន្នន័យគំរូ / Sample data" }, user);
      return doc.id;
    });
  const picture = (tx: Tx, name: string, entityType: string, entityId: string) =>
    tx.attachment.create({ data: { fileName: `${name}.svg`, storageKey: `static:${name}.svg:${entityId}`, mimeType: "image/svg+xml", fileSize: 0, uploadedById: user.id, entityType, entityId } });

  const base = await transaction(async (tx) => {
    const cat = async (nameEn: string) => (await tx.category.findFirst({ where: { nameEn } }))?.id ?? (await tx.category.findFirstOrThrow()).id;
    const unit = async (symbol: string) => (await tx.unit.findFirst({ where: { symbol } }))?.id ?? (await tx.unit.findFirstOrThrow()).id;
    const wh = await tx.warehouse.findFirstOrThrow();
    const bins: string[] = [];
    for (const [binCode, zone] of [["A-01", "A"], ["A-02", "A"], ["B-01", "B"], ["T-01", "T"]]) bins.push((await tx.warehouseLocation.upsert({ where: { binCode }, create: { binCode, zone, rack: "1", warehouseId: wh.id }, update: {} })).id);
    const materials: string[] = [];
    for (const [i, m] of MATERIALS.entries()) {
      const r = await tx.material.create({ data: { code: `MAT-${String(i + 1).padStart(5, "0")}`, nameKh: m[0], nameEn: m[1], categoryId: await cat(m[2]), unitId: await unit(m[3]), brand: m[4] || null, minStock: m[5], reorderLevel: m[5] * 1.5, salePrice: m[6], locationId: bins[i % 3], createdById: user.id } });
      await picture(tx, m[9], "material", r.id);
      materials.push(r.id);
    }
    await tx.numberSequence.upsert({ where: { documentType_resetPeriod: { documentType: "MAT", resetPeriod: "ALL" } }, create: { documentType: "MAT", prefix: "MAT", resetPeriod: "ALL", currentNumber: MATERIALS.length }, update: { currentNumber: MATERIALS.length } });
    const people = async (table: "supplier" | "customer", prefix: string, rows: string[][]) => {
      const ids: string[] = [];
      for (const [i, r] of rows.entries()) {
        const data = { code: `${prefix}-${String(i + 1).padStart(5, "0")}`, name: r[0], contactPerson: r[1], phone: r[2], address: r[3], createdById: user.id };
        ids.push(table === "supplier" ? (await tx.supplier.create({ data })).id : (await tx.customer.create({ data })).id);
      }
      await tx.numberSequence.upsert({ where: { documentType_resetPeriod: { documentType: prefix, resetPeriod: "ALL" } }, create: { documentType: prefix, prefix, resetPeriod: "ALL", currentNumber: rows.length }, update: { currentNumber: rows.length } });
      return ids;
    };
    const suppliers = await people("supplier", "SUP", [["ដេប៉ូសម្ភារៈសំណង់ មេគង្គ", "សុខ ដារ៉ា", "000 111 001", "ភ្នំពេញ"], ["ក្រុមហ៊ុន ដែកអង្គរ", "លី ចាន់", "000 111 002", "កណ្តាល"], ["ហាងគ្រឿងចក្រ រុងរឿង", "ហេង វុទ្ធី", "000 111 003", "ភ្នំពេញ"]]);
    const customers = await people("customer", "CUS", [["អ្នកម៉ៅការ វិចិត្រ", "វិចិត្រ", "000 222 001", "ភ្នំពេញ"], ["ហាងសំណង់ ភូមិថ្មី", "ស្រីមុំ", "000 222 002", "កំពង់ស្ពឺ"]]);
    const projects: string[] = [];
    for (const [i, p] of [["អគារការិយាល័យ ៥ ជាន់", "Office Building 5F", "ក្រុមហ៊ុន អភិវឌ្ឍន៍ ក", 480000], ["វីឡាភូមិបុរី", "Borey Villas", "បុរី សុខា", 260000]].entries()) {
      const r = await tx.project.create({ data: { code: `PRJ-${String(i + 1).padStart(5, "0")}`, nameKh: String(p[0]), nameEn: String(p[1]), customerName: String(p[2]), location: "ភ្នំពេញ", managerName: "គឹម សុភា", siteEngineer: "ចាន់ ណារិទ្ធ", startDate: toDate(day(95)), endDate: toDate(addDays(today(), 200)), contractValue: p[3], createdById: user.id } });
      await tx.projectBudget.createMany({ data: [{ projectId: r.id, budgetCategory: "MATERIAL", budgetAmount: 20000 }, { projectId: r.id, budgetCategory: "EXPENSE", budgetAmount: 3000 }] });
      await tx.projectMember.create({ data: { projectId: r.id, userName: "ចាន់ ណារិទ្ធ", position: "វិស្វករការដ្ឋាន", phone: "000 333 001" } });
      projects.push(r.id);
    }
    await tx.numberSequence.upsert({ where: { documentType_resetPeriod: { documentType: "PRJ", resetPeriod: "ALL" } }, create: { documentType: "PRJ", prefix: "PRJ", resetPeriod: "ALL", currentNumber: 2 }, update: { currentNumber: 2 } });
    if (!(await tx.exchangeRate.count())) await tx.exchangeRate.create({ data: { rate: 4100, effectiveDate: toDate(day(95)) } });
    const machineCategories: string[] = [];
    for (const m of MACHINES) machineCategories.push(await cat(m[2]));
    const money = await tx.cashBankAccount.findMany({ where: { currency: "USD" }, orderBy: { name: "asc" } });
    const capital = await tx.account.findUniqueOrThrow({ where: { code: "3200" } });
    const expense = await tx.expenseCategory.findMany();
    return { materials, suppliers, customers, projects, machineCategories, bank: money[0], cash: money.at(-1)!, capital: capital.id, expense: (nameEn: string) => (expense.find((e) => e.nameEn === nameEn) ?? expense[0]).id };
  });
  const [s1, s2, s3] = base.suppliers;
  const [p1, p2] = base.projects;
  const mat = (i: number, quantity: number, unitCost?: number) => ({ itemType: "MATERIAL", materialId: base.materials[i], quantity: String(quantity), ...(unitCost !== undefined && { unitCost: String(Number(unitCost.toFixed(4))) }) });
  const machine = (i: number, extra = {}) => ({ itemType: "EQUIPMENT", nameKh: MACHINES[i][0], nameEn: MACHINES[i][1], categoryId: base.machineCategories[i], brand: MACHINES[i][3], model: MACHINES[i][4], condition: "GOOD", quantity: String(MACHINES[i][5]), unitCost: String(MACHINES[i][6]), ...extra });

  await save("OPENING_STOCK", 92, { notes: "សមតុល្យដើមគ្រាគំរូ" }, [...MATERIALS.map((m, i) => mat(i, m[7], m[8])), ...MACHINES.map((_, i) => machine(i))]);
  await transaction(async (tx) => {
    for (const e of await tx.equipment.findMany()) await picture(tx, MACHINES.find((m) => m[1] === e.nameEn)![7], "equipment", e.id);
    const mixer = await tx.equipment.findFirstOrThrow({ where: { nameEn: "Bosch Drill" }, orderBy: { code: "asc" } });
    await tx.equipmentAccessory.createMany({ data: [{ equipmentId: mixer.id, accessoryName: "ប្រអប់ស្វាន", quantity: 1 }, { equipmentId: mixer.id, accessoryName: "ផ្លែស្វាន", quantity: 5 }] });
  });
  const units = await prisma.equipment.findMany({ orderBy: { code: "asc" } });
  const unit = (nameEn: string, i = 0) => ({ itemType: "EQUIPMENT", equipmentId: units.filter((u) => u.nameEn === nameEn)[i].id });

  await save("JOURNAL_ENTRY", 91, { description: "ដើមទុនម្ចាស់ដាក់ក្នុងធនាគារ / Owner's capital" }, [{ accountId: base.bank.accountId, debit: "30000", credit: "0", currency: "USD" }, { accountId: base.capital, debit: "0", credit: "30000", currency: "USD" }]);
  await save("JOURNAL_ENTRY", 90, { description: "ដកប្រាក់ចូលបេឡា / Cash for the office" }, [{ accountId: base.cash.accountId, debit: "3000", credit: "0", currency: "USD" }, { accountId: base.bank.accountId, debit: "0", credit: "3000", currency: "USD" }]);

  // Each month: goods arrive, go out to the sites and are paid for.
  for (const [month, back] of [80, 48, 18].entries()) {
    const po = await save("PURCHASE_ORDER", back, { supplierId: s1, expectedDate: day(back - 3) }, [mat(0, 300 + month * 50, 5.1), mat(3, 40, 10.5)]);
    const lines = await prisma.purchaseOrderItem.findMany({ where: { parentId: po } });
    await save("GOODS_RECEIPT", back - 3, { supplierId: s1, purchaseOrderId: po, supplierInvoiceNo: `MK-${1041 + month * 37}`, dueDate: day(back - 33), receivedBy: "សុខ ពិសី" }, lines.map((l) => ({ itemType: "MATERIAL", materialId: l.materialId, purchaseOrderItemId: l.id, quantity: l.quantity.toString(), unitCost: l.unitCost.toString() })));
    await save("GOODS_RECEIPT", back - 5, { supplierId: s2, supplierInvoiceNo: `AK-${302 + month * 11}`, cashAccountId: base.bank.id, receivedBy: "សុខ ពិសី" }, [mat(1, 200, 7.4 + month * 0.1)]);
    await save("STOCK_ISSUE", back - 6, { projectId: p1, receiverName: "ចាន់ ណារិទ្ធ", purpose: "ចាក់បេតុង" }, [mat(0, 220 + month * 40), mat(1, 240), mat(3, 25)]);
    await save("STOCK_ISSUE", back - 9, { projectId: p2, receiverName: "មាស សំណាង", purpose: "រៀបជញ្ជាំង" }, [mat(4, 4500), mat(0, 90), mat(6, 12)]);
    await save("EXPENSE", back - 7, { categoryId: base.expense("Transportation"), description: "ដឹកជញ្ជូនសម្ភារៈទៅការដ្ឋាន", projectId: p1, cashAccountId: base.cash.id, amount: String(85 + month * 10) });
    await save("EXPENSE", back - 8, { categoryId: base.expense("Office & General"), description: "ចំណាយការិយាល័យ", cashAccountId: base.cash.id, amount: "140" });
    const invoice = await save("CUSTOMER_INVOICE", back - 10, { customerId: base.customers[month % 2], dueDate: day(back - 25), discount: "5", tax: "0" }, [{ materialId: base.materials[6], quantity: String(6 + month), unitPrice: "62" }, { materialId: base.materials[8], quantity: "4", unitPrice: "38" }]);
    if (month < 2) await save("CUSTOMER_PAYMENT", back - 12, { receivableId: invoice, cashAccountId: base.cash.id, paymentMethod: "CASH", amount: month ? "300" : "519" });
  }
  const first = await prisma.supplierInvoice.findFirstOrThrow({ where: { supplierId: s1 }, orderBy: { invoiceDate: "asc" } });
  await save("SUPPLIER_PAYMENT", 40, { supplierInvoiceId: first.id, cashAccountId: base.bank.id, paymentMethod: "BANK_TRANSFER", amount: first.total.toString() });

  // Tools out, back, broken and overdue.
  const lend = async (back: number, due: number, projectId: string, receiverName: string, items: object[]) => save("STOCK_ISSUE", back, { projectId, receiverName, expectedReturnDate: day(due), purpose: "ប្រើនៅការដ្ឋាន" }, items);
  await lend(60, 45, p1, "ចាន់ ណារិទ្ធ", [unit("Bosch Drill"), unit("Makita Grinder")]);
  const loans = await prisma.equipmentAssignment.findMany({ where: { status: "ACTIVE" }, orderBy: { assignmentNo: "asc" } });
  await save("EQUIPMENT_RETURN", 44, { returnedBy: "ចាន់ ណារិទ្ធ", receivedBy: "សុខ ពិសី" }, [{ assignmentId: loans[0].id, conditionAfter: "GOOD" }, { assignmentId: loans[1].id, conditionAfter: "DAMAGED", damageDescription: "ខូចកុងតាក់ ម៉ូទ័រឮខុសធម្មតា" }]);
  await lend(20, 6, p1, "ចាន់ ណារិទ្ធ", [unit("Generator 5kW"), unit("Water Pump 3in")]);
  await lend(12, -10, p2, "មាស សំណាង", [unit("Concrete Mixer"), unit("Bosch Drill", 1)]);
  await save("MAINTENANCE", 30, { equipmentId: unit("Generator 5kW", 1).equipmentId, maintenanceType: "PREVENTIVE", problem: "ប្តូរប្រេងម៉ាស៊ីន និងសម្អាត", provider: "ហាងគ្រឿងចក្រ រុងរឿង", repairStart: day(30), repairEnd: day(28), laborCost: "15", partsCost: "22", cashAccountId: base.cash.id, result: "REPAIRED", nextServiceDate: addDays(today(), 60), projectId: p1 });
  await save("STOCK_ADJUSTMENT", 15, { reason: "ស៊ីម៉ងត៍ប៉ះទឹកភ្លៀង ខូច ៥ បាវ" }, [{ materialId: base.materials[0], physicalQty: String(Number((await prisma.materialBalance.findFirstOrThrow({ where: { materialId: base.materials[0] } })).quantityOnHand) - 5) }]);
  await save("STOCK_RESERVATION", 3, { projectId: p2, requestedBy: "មាស សំណាង", requiredDate: addDays(today(), 7), expiryDate: addDays(today(), 14) }, [mat(7, 60), mat(10, 100)]);

  // Left waiting, so the approval center has work in it.
  await save("PURCHASE_REQUEST", 2, { projectId: p1, requiredDate: addDays(today(), 10) }, [{ ...mat(9, 100), estimatedCost: "1.1" }, { ...mat(5, 80), estimatedCost: "9" }], false);
  await save("GOODS_RECEIPT", 1, { supplierId: s3, supplierInvoiceNo: "RR-2210", receivedBy: "សុខ ពិសី" }, [mat(9, 100, 1.1), machine(5, { quantity: "1", condition: "NEW", serialNumbers: "WB30-77810" })], false);
  await save("STOCK_ISSUE", 0, { projectId: p1, receiverName: "ចាន់ ណារិទ្ធ", purpose: "លាបថ្នាំជាន់ទី ២" }, [mat(6, 10)], false);
  await transaction((tx) => audit(tx, user, { action: "CREATE", entityType: "sampleData" }));
}

/**
 * Clears everything except people, company details and the basic lists, ready for real work.
 * Only possible while the sample data is there, and a backup is made first.
 */
export async function removeSample(user: User) {
  if (!(await getSettings()).sampleData) throw new AppError("SAMPLE_NONE");
  await backupNow("MANUAL", user).catch(() => null);
  await transaction(async (tx) => {
    const keep = new Set(["_prisma_migrations", "users", "roles", "permissions", "role_permissions", "user_sessions", "system_settings", "warehouses", "warehouse_locations", "categories", "units", "accounts", "cash_bank_accounts", "expense_categories", "exchange_rates", "notification_settings", "backups", "audit_logs", "attachments"]);
    const all = (await tx.$queryRaw<{ t: string }[]>`SELECT tablename::text AS t FROM pg_tables WHERE schemaname = 'public'`).map((r) => r.t).filter((t) => !keep.has(t));
    await tx.$executeRawUnsafe(`TRUNCATE ${all.map((t) => `"${t}"`).join(", ")}`);
    await tx.attachment.deleteMany({ where: { entityType: { not: "company" } } });
    await setSettings(tx, { sampleData: false });
    await audit(tx, user, { action: "DELETE", entityType: "sampleData" });
  });
}
