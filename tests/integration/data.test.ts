import { rm } from "node:fs/promises";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import writeExcelFile from "write-excel-file/node";
import { prisma } from "@/lib/prisma";
import { setSettings } from "@/lib/settings";
import { translator } from "@/lib/translate";
import { formatDate, today } from "@/lib/utils";
import { dashboard } from "@/modules/dashboard";
import { isListKey, listFilters, runList } from "@/modules/lists";
import { REPORTS, runReport } from "@/modules/reports";
import { reconcile } from "@/services/accounting.service";
import { backupNow, createBackupFile, readBackup, restore } from "@/services/backup.service";
import { checkImport, confirmImport, type ImportRow } from "@/services/import.service";
import { insertSample, isEmpty, removeSample } from "@/services/sample.service";
import { admin, approve, fails, id, material, reset, run, staff, stock } from "./helpers";

const t = translator("en");
const excel = async (rows: (string | number)[][]) => writeExcelFile([{ sheet: "Data", data: rows.map((r) => r.map((value) => ({ value, type: typeof value === "number" ? Number : String }))) as never }]).toBuffer();
const problems = (rows: unknown) => (rows as ImportRow[]).filter((r) => r.error).map((r) => [r.line, r.error!.code]);
const LISTS = ["materials", "equipment", "assignments", "movements", "categories", "units", "locations", "suppliers", "customers", "projects", "supplierInvoices", "purchaseHistory", "accounts", "cashAccounts", "transactions", "expenseCategories", "fixedAssets", "approvals", "editRequests", "auditLogs", "exchangeRates",
  "GOODS_RECEIPT", "STOCK_ISSUE", "EQUIPMENT_RETURN", "STOCK_RESERVATION", "STOCK_ADJUSTMENT", "STOCK_COUNT", "STOCK_TRANSFER", "OPENING_STOCK", "PURCHASE_REQUEST", "PURCHASE_ORDER", "SUPPLIER_PAYMENT", "PURCHASE_RETURN", "MAINTENANCE", "EXPENSE", "JOURNAL_ENTRY", "CUSTOMER_INVOICE", "CUSTOMER_PAYMENT", "ASSET_DISPOSAL"];

describe("importing from Excel", () => {
  beforeEach(reset);

  it("14. duplicate codes are found, in the file and in the system", async () => {
    await material("Cement");
    const category = (await prisma.category.findUniqueOrThrow({ where: { id: await id.category("MATERIAL") } })).nameEn;
    const file = await excel([
      ["Code", "Khmer name *", "English name *", "Category *", "Unit *", "Minimum stock"],
      ["T-Cement", "ក", "A", category, "bag", 5], ["N-1", "ខ", "B", category, "bag", 5], ["n-1", "គ", "C", category, "kg", 5], ["N-2", "ឃ", "D", "No such category", "bag", 5], ["N-3", "", "E", category, "bag", 5], ["N-4", "ង", "F", category, "bag", "many"], ["", "ច", "G", category, "bag", 0],
    ]);
    const job = await checkImport("materials", "materials.xlsx", file, admin, t);
    expect(problems(job.rows)).toEqual([[2, "IMPORT_EXISTS"], [4, "IMPORT_TWICE"], [5, "IMPORT_UNKNOWN"], [6, "REQUIRED"], [7, "BAD_NUMBER"]]);
    expect(await prisma.material.count()).toBe(1); // checking saves nothing
    expect(await confirmImport(job.id, admin)).toMatchObject({ saved: 2 });
    expect(await prisma.material.count()).toBe(3);
    await fails(confirmImport(job.id, admin), "ALREADY_DONE");
  });

  it("opening stock and machines wait for approval, and a serial number is accepted once", async () => {
    const m = await material("Cement");
    const opening = await checkImport("opening", "opening.xlsx", await excel([["Material *", "Quantity *", "Unit cost *"], ["T-Cement", 500, 5], ["T-Cement", 1, 1]]), staff, t);
    expect(problems(opening.rows)).toEqual([[3, "IMPORT_TWICE"]]);
    await confirmImport(opening.id, staff);
    expect((await stock(m.id)).onHand).toBe(0);
    await approve((await prisma.approvalRequest.findFirstOrThrow()).id);
    expect(await stock(m.id)).toMatchObject({ onHand: 500, value: 2500 });

    const category = (await prisma.category.findUniqueOrThrow({ where: { id: await id.category("EQUIPMENT") } })).nameEn;
    const head = ["Code", "Khmer name *", "English name *", "Category *", "Serial number", "Unit cost *"];
    const price = t("f.purchasePrice");
    const machines = await excel([[...head.slice(0, 5), `${price} *`], ["", "ស្វាន", "Drill", category, "SN-1", 150], ["EQ-9", "ស្វាន", "Drill", category, "sn-1", 150]]);
    const job = await checkImport("equipment", "machines.xlsx", machines, admin, t);
    expect(problems(job.rows)).toEqual([[3, "IMPORT_TWICE"]]);
    await confirmImport(job.id, admin);
    expect(await prisma.equipment.count()).toBe(0);
    await approve((await prisma.approvalRequest.findFirstOrThrow({ where: { status: "PENDING" } })).id, { override: true, comment: "own" });
    expect(await prisma.equipment.count()).toBe(1);
    expect((await run(reconcile)).ok).toBe(true);
  });

  it("refuses other files and people without the permission", async () => {
    await fails(checkImport("materials", "x.xlsx", Buffer.from("not a workbook"), admin, t), "NOT_EXCEL");
    await fails(checkImport("materials", "x.xlsx", await excel([["a", "b"], ["c", "d"]]), admin, t), "IMPORT_HEADINGS");
    await fails(checkImport("materials", "x.xlsx", Buffer.from(""), { ...staff, permissions: [] }, t), "FORBIDDEN");
  });
});

describe("with the sample data", () => {
  beforeAll(async () => {
    await reset();
    await run((tx) => setSettings(tx, { companyNameEn: "Kept Company" }));
    await insertSample(admin);
  }, 180_000);
  afterAll(async () => {
    for (const b of await prisma.backup.findMany()) await rm(path.join(process.cwd(), ".storage", "backups", b.id), { recursive: true, force: true });
  });

  it("the books agree", async () => {
    const r = await run(reconcile);
    expect(r.rows.filter((x) => !x.ok)).toEqual([]);
    expect(await isEmpty()).toBe(false);
    await fails(insertSample(admin), "SAMPLE_NOT_EMPTY");
  });

  it.each(LISTS)("list %s: every column sorts, every filter works", async (key) => {
    expect(isListKey(key)).toBe(true);
    const ctx = { t, user: admin };
    const list = await runList(key, {}, ctx);
    if (!["STOCK_COUNT", "STOCK_TRANSFER", "PURCHASE_RETURN", "ASSET_DISPOSAL", "editRequests"].includes(key)) expect(list.total).toBeGreaterThan(0);
    for (const c of list.columns.filter((x) => x.sortable)) await runList(key, { sort: c.key, dir: "desc" }, ctx);
    const { filters } = await listFilters(key, ctx);
    for (const f of filters) for (const o of f.options ?? []) await runList(key, { [f.name]: o.value, q: "a 1", from: "2020-01-01", to: today() }, ctx);
    for (const f of filters.filter((x) => x.lookup)) expect((await runList(key, { [f.name]: admin.id }, ctx)).total).toBe(0);
  });

  it.each(Object.keys(REPORTS))("report %s", async (key) => {
    const r = await runReport(key, { from: "2020-01-01", to: today() }, admin, t);
    if (key !== "depreciation") expect(r.sections.some((s) => s.rows.length)).toBe(true);
    for (const s of r.sections) for (const row of s.rows) for (const c of r.columns) expect(row.cells[c.key]).not.toBeUndefined();
    expect(r.period).toContain(formatDate(today()));
  });

  it("the statements agree with each other", async () => {
    const of = async (key: string) => runReport(key, { from: "2020-01-01", to: today() }, admin, t);
    const [trial, sheet, pl, cash] = await Promise.all(["trialBalance", "balanceSheet", "profitLoss", "cashFlow"].map(of));
    expect(trial.sections[0].total!.debit).toBe(trial.sections[0].total!.credit);
    expect(sheet.sections[0].total!.amount).toBe(sheet.sections[3].total!.amount);
    const accumulated = sheet.sections[2].rows.at(-1)!.cells.amount;
    expect(pl.sections[3].total!.amount).toBe(accumulated);
    const banks = await prisma.bankTransaction.aggregate({ _sum: { amountIn: true, amountOut: true } });
    expect(cash.sections.at(-1)!.total!.amount).toBeCloseTo(Number(banks._sum.amountIn) - Number(banks._sum.amountOut), 2);
  });

  it("staff never receive costs or financial figures", async () => {
    const d = await dashboard(staff, t);
    expect(d.kpi).toMatchObject({ value: expect.any(Number), purchases: expect.any(Number), issues: 0, maintenance: 0 });
    expect(d.charts.categories).toEqual([]);
    const materials = await runList("materials", {}, { t, user: staff });
    expect(materials.columns.map((c) => c.key)).not.toContain("averageCost");
    await fails(runReport("profitLoss", {}, staff, t), "FORBIDDEN");
    await fails(runList("JOURNAL_ENTRY", {}, { t, user: staff }), "FORBIDDEN");
    expect((await runList("approvals", {}, { t, user: staff })).total).toBe(0);
  });

  it("15. a backup can be tested and restored", async () => {
    const before = await prisma.material.findMany({ orderBy: { code: "asc" }, include: { balances: true } });
    const { data } = await createBackupFile();
    expect(data.includes(Buffer.from("Cement"))).toBe(false); // encrypted
    await prisma.supplier.create({ data: { code: "SUP-NEW", name: "After the backup" } });

    const tested = await restore(data, admin, true);
    expect(tested).toMatchObject({ balanced: true, missingFiles: 0 });
    expect(await prisma.supplier.count({ where: { code: "SUP-NEW" } })).toBe(1); // a test changes nothing

    await restore(data, admin, false);
    expect(await prisma.supplier.count({ where: { code: "SUP-NEW" } })).toBe(0);
    expect(await prisma.material.findMany({ orderBy: { code: "asc" }, include: { balances: true } })).toEqual(before);
    expect((await run(reconcile)).ok).toBe(true);

    const broken = Buffer.from(data);
    broken[broken.length - 40] ^= 1;
    await fails(restore(broken, admin, true), "BACKUP_DAMAGED");

    const kept = await backupNow("MANUAL", admin);
    expect((await readBackup(kept.id)).data.length).toBe(kept.fileSize);
  });

  it("removing the sample leaves people, settings and the basic lists", async () => {
    await removeSample(admin);
    expect(await isEmpty()).toBe(true);
    expect(await prisma.user.count()).toBe(2);
    expect(await prisma.unit.count()).toBeGreaterThan(5);
    expect((await prisma.systemSetting.findUnique({ where: { settingKey: "companyNameEn" } }))?.settingValue).toBe("Kept Company");
    await fails(removeSample(admin), "SAMPLE_NONE");
  });
});
