import "server-only";
import { D } from "@/lib/calculations";
import { AppError } from "@/lib/errors";
import type { T } from "@/lib/translate";
import { can, type Permission, type SessionUser } from "@/lib/permissions";
import { model, prisma } from "@/lib/prisma";
import { isIsoDate, today, toDate } from "@/lib/utils";
import { isUuid } from "@/lib/validations";
import type { Cell, Column, ColumnType, Filter, ListParams, ListResult, Row } from "@/types/list";
import type { DocKey } from "@/types/defs";
import { DOCS } from "./documents";
import { MASTERS } from "./masters";

// Rows come from tables picked at run time, so their fields are only known then.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type R = any;
type Ctx = { t: T; user: SessionUser };
type Col = { key: string; type?: ColumnType; label?: string; /** Database path to sort by; false when it cannot be sorted. */ sort?: string | false; get?: (r: R, c: Ctx) => Cell; cost?: boolean; minor?: boolean; total?: boolean };
type Choice = { name: string; label?: string; prefix?: string; values?: readonly string[]; lookup?: Filter["lookup"]; where: (v: string) => object | Promise<object> };
type Def = {
  title: string;
  view: Permission;
  model: string;
  include?: object;
  search: string[];
  date?: string;
  filters?: Choice[];
  base?: object;
  order: object[];
  columns: Col[];
  href?: (r: R) => string;
  alert?: (r: R) => boolean;
};

const money = (key: string, get?: Col["get"], more: Partial<Col> = {}): Col => ({ key, type: "money", get, total: true, ...more });
const num = (key: string, get?: Col["get"], more: Partial<Col> = {}): Col => ({ key, type: "number", get, ...more });
const code = (key = "docNo", label?: string): Col => ({ key, type: "code", label });
const date = (key: string, label?: string, more: Partial<Col> = {}): Col => ({ key, type: "date", label, ...more });
const named = (key: string, path: string, label = `f.${key}`): Col => ({ key, label, get: (r, { t }) => t.nameOf(path ? r[path] : r), sort: path ? `${path}.nameEn` : "nameEn" });
const status = (key = "status", get?: Col["get"]): Col => ({ key, type: "status", get });
const equals = (name: string, prefix: string, values: readonly string[], label?: string): Choice => ({ name, label, prefix, values, where: (v) => ({ [name]: v }) });
const byId = (name: string, lookup: Filter["lookup"], label?: string): Choice => ({ name, lookup, label, where: (v) => (isUuid(v) ? { [name]: v } : {}) });

const DOC_STATUS = ["DRAFT", "PENDING", "APPROVED", "REJECTED", "CANCELLED", "REVERSED"] as const;
const EQUIPMENT_STATUS = ["AVAILABLE", "RESERVED", "IN_USE", "UNDER_REPAIR", "DAMAGED", "LOST", "RETIRED"] as const;
const maker: Col = { key: "createdBy", get: (r) => r.createdBy?.name, sort: "createdBy.name", minor: true };
const docStatus = status();
const project = named("projectId", "project");
const supplier: Col = { key: "supplierId", get: (r) => r.supplier?.name, sort: "supplier.name" };
const count: Col = { key: "lines", type: "number", get: (r) => r._count.items, sort: false };

async function lowStockIds() {
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT m.id::text FROM materials m LEFT JOIN material_balances b ON b.material_id = m.id
    WHERE m.status = 'ACTIVE' AND m.min_stock > 0 AND COALESCE(b.quantity_on_hand - b.reserved_quantity, 0) < m.min_stock`;
  return rows.map((r) => r.id);
}

/** List of one kind of document: number, date, who and what, amount and status. */
function docs(type: DocKey, columns: Col[], more: Partial<Def> = {}): Def {
  const def = DOCS[type];
  return {
    title: `doc.${type}.list`, view: def.view, model: def.model, include: { createdBy: true, ...more.include }, search: ["docNo", ...(more.search ?? [])], date: "docDate",
    filters: [equals("status", "status", more.filters?.length === 0 ? [] : DOC_STATUS), ...(more.filters ?? [])],
    order: [{ docDate: "desc" }, { docNo: "desc" }], href: (r) => `${def.route}/${r.id}`, alert: (r) => r.status === "PENDING",
    columns: [code(), date("docDate"), ...columns, maker, docStatus],
    ...(more.base && { base: more.base }),
  };
}
const withStatuses = (d: Def, values: readonly string[]): Def => ({ ...d, filters: d.filters!.map((f) => (f.name === "status" ? { ...f, values } : f)) });

const balance = (r: R) => r.balances[0];
const available = (r: R) => (balance(r) ? D(balance(r).quantityOnHand).minus(balance(r).reservedQuantity).toNumber() : 0);

const LISTS: Record<string, Def> = {
  materials: {
    title: "nav.materials", view: "inventory.view", model: "material", include: { category: true, unit: true, balances: true, location: true }, search: ["code", "nameKh", "nameEn", "brand", "category.nameKh", "category.nameEn"],
    filters: [
      byId("categoryId", "materialCategory"),
      { name: "status", prefix: "stockStatus", values: ["LOW", "OUT", "IN_STOCK", "INACTIVE"], where: async (v) => (v === "LOW" ? { id: { in: await lowStockIds() } } : v === "INACTIVE" ? { status: "INACTIVE" } : v === "OUT" ? { status: "ACTIVE", balances: { none: { quantityOnHand: { gt: 0 } } } } : { balances: { some: { quantityOnHand: { gt: 0 } } } }) },
      byId("locationId", "location"),
    ],
    order: [{ code: "asc" }], href: (r) => `/materials/${r.id}`, alert: (r) => r.status === "ACTIVE" && D(r.minStock).gt(0) && available(r) < Number(r.minStock),
    columns: [
      { key: "image", type: "image", sort: false }, code("code"), named("name", ""), named("categoryId", "category"),
      num("onHand", (r) => Number(balance(r)?.quantityOnHand ?? 0), { sort: false }), num("reserved", (r) => Number(balance(r)?.reservedQuantity ?? 0), { sort: false }), num("available", available, { sort: false }),
      { key: "unitId", get: (r) => r.unit.symbol, sort: "unit.symbol" }, num("minStock", undefined, { minor: true }),
      money("averageCost", (r) => Number(balance(r)?.averageCost ?? 0), { cost: true, sort: false, total: false }), money("stockValue", (r) => Number(balance(r)?.totalValue ?? 0), { cost: true, sort: false }),
      { key: "locationId", get: (r) => r.location?.binCode, sort: "location.binCode", minor: true }, status(),
    ],
  },
  equipment: {
    title: "nav.equipment", view: "inventory.view", model: "equipment", include: { category: true, currentProject: true, location: true }, search: ["code", "nameKh", "nameEn", "brand", "model", "serialNumber", "currentHolder"],
    filters: [byId("categoryId", "equipmentCategory"), equals("status", "status", EQUIPMENT_STATUS), equals("condition", "condition", ["NEW", "GOOD", "FAIR", "DAMAGED", "LOST"]), { ...byId("projectId", "project"), where: (v) => (isUuid(v) ? { currentProjectId: v } : {}) }],
    date: "purchaseDate", order: [{ code: "asc" }], href: (r) => `/equipment/${r.id}`, alert: (r) => ["DAMAGED", "LOST"].includes(r.status),
    columns: [
      { key: "image", type: "image", sort: false }, code("code"), named("name", ""), named("categoryId", "category"), { key: "brand" }, { key: "serialNumber" },
      { key: "currentHolder" }, { ...named("projectId", "currentProject"), minor: true }, { key: "condition", get: (r, { t }) => t(`condition.${r.condition}`) },
      money("purchasePrice", undefined, { cost: true, minor: true }), { key: "locationId", get: (r) => r.location?.binCode, sort: "location.binCode", minor: true }, status(),
    ],
  },
  assignments: {
    title: "tab.assignments", view: "inventory.view", model: "equipmentAssignment", include: { equipment: true, project: true }, search: ["assignmentNo", "issuedTo", "equipment.code", "equipment.nameKh", "equipment.nameEn", "equipment.serialNumber"], date: "issueDate",
    filters: [{ name: "status", prefix: "loan", values: ["ACTIVE", "OVERDUE", "RETURNED", "LOST"], where: (v) => (v === "OVERDUE" ? { status: "ACTIVE", expectedReturnDate: { lt: toDate(today()) } } : { status: v }) }, byId("projectId", "project")],
    order: [{ issueDate: "desc" }, { assignmentNo: "desc" }], href: (r) => `/equipment/${r.equipmentId}`, alert: (r) => r.status === "ACTIVE" && !!r.expectedReturnDate && r.expectedReturnDate < toDate(today()),
    columns: [code("assignmentNo"), { key: "equipmentCode", type: "code", get: (r) => r.equipment.code, sort: "equipment.code" }, named("equipmentName", "equipment"), { key: "issuedTo" }, project, date("issueDate"), date("expectedReturnDate"), date("actualReturnDate"), status("status", (r) => (r.status === "ACTIVE" ? (r.expectedReturnDate && r.expectedReturnDate < toDate(today()) ? "OVERDUE" : "IN_USE") : r.status))],
  },
  movements: {
    title: "tab.movements", view: "inventory.view", model: "stockMovement", include: { material: { include: { unit: true } }, project: true }, search: ["movementNo", "referenceNo", "material.code", "material.nameKh", "material.nameEn"], date: "movementDate",
    filters: [byId("materialId", "material"), equals("movementType", "movement", ["OPENING", "RECEIPT", "ISSUE", "SALE", "ADJUSTMENT", "COUNT", "PURCHASE_RETURN", "REVERSAL"]), byId("projectId", "project")],
    order: [{ createdAt: "desc" }, { movementNo: "desc" }], href: (r) => `${DOCS[r.referenceType as DocKey].route}/${r.referenceId}`,
    columns: [
      date("movementDate"), code("referenceNo"), { key: "movementType", get: (r, { t }) => t(`movement.${r.movementType}`) }, { key: "materialCode", type: "code", get: (r) => r.material.code, sort: "material.code" }, named("materialId", "material"),
      num("quantityIn", (r) => Number(r.quantityIn) || null, { total: true }), num("quantityOut", (r) => Number(r.quantityOut) || null, { total: true }), num("balanceAfter"), { key: "unitId", get: (r) => r.material.unit.symbol, sort: "material.unit.symbol" },
      money("unitCost", undefined, { cost: true, total: false, minor: true }), money("totalCost", undefined, { cost: true, minor: true }), { ...project, minor: true },
    ],
  },
  categories: { title: "tab.categories", view: "inventory.view", model: "category", include: { parent: true, _count: { select: { materialCategory: true, equipmentCategory: true } } }, search: ["nameKh", "nameEn"], filters: [equals("categoryType", "itemType", ["MATERIAL", "EQUIPMENT"])], order: [{ categoryType: "asc" }, { nameEn: "asc" }], columns: [{ key: "nameKh" }, { key: "nameEn" }, { key: "categoryType", get: (r, { t }) => t(`itemType.${r.categoryType}`) }, named("parentId", "parent"), num("items", (r) => r._count.materialCategory + r._count.equipmentCategory, { sort: false }), status()] },
  units: { title: "tab.units", view: "inventory.view", model: "unit", search: ["nameKh", "nameEn", "symbol"], order: [{ nameEn: "asc" }], columns: [{ key: "symbol" }, { key: "nameKh" }, { key: "nameEn" }, status()] },
  locations: { title: "tab.locations", view: "inventory.view", model: "warehouseLocation", include: { _count: { select: { materialLocation: true, equipmentLocation: true } } }, search: ["binCode", "zone", "rack", "shelf"], order: [{ binCode: "asc" }], columns: [code("binCode"), { key: "zone" }, { key: "rack" }, { key: "shelf" }, num("items", (r) => r._count.materialLocation + r._count.equipmentLocation, { sort: false }), status()] },
  suppliers: {
    title: "nav.suppliers", view: "purchase.view", model: "supplier", include: { invoices: { where: { status: { not: "CANCELLED" } } } }, search: ["code", "name", "phone", "contactPerson", "email"], filters: [equals("status", "status", ["ACTIVE", "INACTIVE"])], order: [{ code: "asc" }], href: (r) => `/suppliers/${r.id}`,
    columns: [code("code"), { key: "name", label: "f.supplierName" }, { key: "contactPerson" }, { key: "phone" }, { key: "address", minor: true }, money("purchased", (r) => sumOf(r.invoices, "total"), { sort: false }), money("paidAmount", (r) => sumOf(r.invoices, "paidAmount"), { sort: false }), money("balance", (r) => sumOf(r.invoices, "balance"), { sort: false }), status()],
  },
  customers: {
    title: "tab.customers", view: "sale.create", model: "customer", include: { invoices: { where: { status: "APPROVED" } } }, search: ["code", "name", "phone", "contactPerson", "email"], filters: [equals("status", "status", ["ACTIVE", "INACTIVE"])], order: [{ code: "asc" }], href: (r) => `/sales/customers/${r.id}`,
    columns: [code("code"), { key: "name", label: "f.customerName" }, { key: "contactPerson" }, { key: "phone" }, { key: "address", minor: true }, money("sold", (r) => sumOf(r.invoices, "total"), { sort: false }), money("paid", (r) => sumOf(r.invoices, "paid"), { sort: false }), money("balance", (r) => sumOf(r.invoices, "balance"), { sort: false }), status()],
  },
  projects: {
    title: "nav.projects", view: "project.view", model: "project", include: { usage: { select: { totalCost: true } }, expenses: { select: { amount: true } }, _count: { select: { equipmentCurrentProject: true } } }, search: ["code", "nameKh", "nameEn", "customerName", "location", "managerName"], date: "startDate",
    filters: [equals("projectStatus", "projectStatus", ["PLANNING", "ACTIVE", "ON_HOLD", "COMPLETED", "CANCELLED"], "f.status")], order: [{ code: "desc" }], href: (r) => `/projects/${r.id}`,
    columns: [code("code"), named("name", ""), { key: "customerName" }, { key: "location", label: "f.projectLocation", minor: true }, { key: "managerName", minor: true }, date("startDate"), date("endDate"), num("equipmentOut", (r) => r._count.equipmentCurrentProject, { sort: false }), money("projectCost", (r) => sumOf(r.usage, "totalCost") + sumOf(r.expenses, "amount"), { cost: true, sort: false }), status("projectStatus", (r) => `P_${r.projectStatus}`)],
  },
  supplierInvoices: {
    title: "tab.supplierInvoices", view: "purchase.view", model: "supplierInvoice", include: { supplier: true }, search: ["invoiceNo", "sourceNo", "supplier.name"], date: "invoiceDate",
    filters: [{ name: "status", prefix: "payStatus", values: ["UNPAID", "PARTIAL", "PAID", "OVERDUE", "CANCELLED"], where: (v) => (v === "OVERDUE" ? { status: { in: ["UNPAID", "PARTIAL"] }, dueDate: { lte: toDate(today()) } } : { status: v }) }, byId("supplierId", "supplier")],
    order: [{ invoiceDate: "desc" }, { createdAt: "desc" }], href: (r) => `${DOCS[r.sourceType as DocKey].route}/${r.sourceId}`, alert: (r) => D(r.balance).gt(0) && !!r.dueDate && r.dueDate <= toDate(today()),
    columns: [code("invoiceNo"), code("sourceNo"), supplier, date("invoiceDate"), date("dueDate"), money("total"), money("paidAmount"), money("balance"), status()],
  },
  purchaseHistory: {
    title: "tab.history", view: "purchase.view", model: "goodsReceiptItem", include: { material: { include: { unit: true } }, parent: { include: { supplier: true, purchaseOrder: true } } }, search: ["parent.docNo", "parent.supplier.name", "material.code", "material.nameKh", "material.nameEn", "nameKh", "nameEn"], date: "parent.docDate", base: { parent: { status: "APPROVED" } },
    filters: [{ ...byId("supplierId", "supplier"), where: (v) => (isUuid(v) ? { parent: { supplierId: v, status: "APPROVED" } } : {}) }, equals("itemType", "itemType", ["MATERIAL", "EQUIPMENT"])], order: [{ parent: { docDate: "desc" } }, { parent: { docNo: "desc" } }], href: (r) => `/stock-in/${r.parentId}`,
    columns: [
      { key: "docDate", type: "date", get: (r) => iso(r.parent.docDate), sort: "parent.docDate" }, { key: "docNo", type: "code", get: (r) => r.parent.docNo, sort: "parent.docNo" }, { key: "purchaseOrderId", type: "code", get: (r) => r.parent.purchaseOrder?.docNo, sort: "parent.purchaseOrder.docNo" },
      { key: "supplierId", get: (r) => r.parent.supplier.name, sort: "parent.supplier.name" }, { key: "item", get: (r, { t }) => (r.material ? `${r.material.code} ${t.nameOf(r.material)}` : t.nameOf(r)), sort: false }, num("quantity"), { key: "unitId", get: (r, { t }) => r.material?.unit.symbol ?? t("unit.machine"), sort: false },
      money("total", (r) => D(r.total).div(r.parent.exchangeRate).toDecimalPlaces(2).toNumber(), { sort: false }),
    ],
  },
  accounts: {
    title: "tab.accounts", view: "accounting.view", model: "account", include: { parent: true }, search: ["code", "nameKh", "nameEn"], filters: [equals("accountType", "accountType", ["ASSET", "LIABILITY", "EQUITY", "INCOME", "EXPENSE"])], order: [{ code: "asc" }], href: (r) => `/reports/generalLedger?accountId=${r.id}`,
    columns: [code("code", "f.accountCode"), { key: "nameKh" }, { key: "nameEn" }, { key: "accountType", get: (r, { t }) => t(`accountType.${r.accountType}`) }, { key: "parentId", get: (r) => r.parent?.code, sort: "parent.code" }, status()],
  },
  cashAccounts: { title: "tab.cashBank", view: "accounting.view", model: "cashBankAccount", include: { account: true, transactions: { select: { amountIn: true, amountOut: true } } }, search: ["name", "bankName", "accountNumber"], order: [{ name: "asc" }], href: (r) => `/accounting/transactions?cashAccountId=${r.id}`, columns: [{ key: "name" }, { key: "bankName" }, { key: "accountNumber" }, { key: "currency" }, { key: "accountId", get: (r, { t }) => `${r.account.code} ${t.nameOf(r.account)}`, sort: "account.code" }, money("balance", (r) => D(sumOf(r.transactions, "amountIn")).minus(sumOf(r.transactions, "amountOut")).toNumber(), { sort: false }), status()] },
  transactions: { title: "tab.transactions", view: "accounting.view", model: "bankTransaction", include: { cashAccount: true, journalEntry: true }, search: ["referenceNo", "journalEntry.description", "journalEntry.docNo"], date: "transactionDate", filters: [byId("cashAccountId", "cashAccount"), { name: "transactionType", label: "f.type", prefix: "doc", values: ["GOODS_RECEIPT", "SUPPLIER_PAYMENT", "CUSTOMER_PAYMENT", "EXPENSE", "MAINTENANCE", "JOURNAL_ENTRY", "PURCHASE_RETURN", "ASSET_DISPOSAL"], where: (v) => ({ transactionType: v }) }], order: [{ transactionDate: "desc" }, { createdAt: "desc" }], href: (r) => `/accounting/journals/${r.journalEntryId}`, columns: [date("transactionDate"), code("referenceNo"), { key: "type", get: (r, { t }) => t(`doc.${r.transactionType}`), sort: "transactionType" }, { key: "cashAccountId", get: (r) => r.cashAccount.name, sort: "cashAccount.name" }, { key: "description", get: (r) => r.journalEntry.description, sort: "journalEntry.description" }, money("amountIn", (r) => Number(r.amountIn) || null), money("amountOut", (r) => Number(r.amountOut) || null)] },
  expenseCategories: { title: "tab.expenseCategories", view: "accounting.view", model: "expenseCategory", include: { account: true }, search: ["nameKh", "nameEn"], order: [{ nameEn: "asc" }], columns: [{ key: "nameKh" }, { key: "nameEn" }, { key: "accountId", get: (r, { t }) => `${r.account.code} ${t.nameOf(r.account)}`, sort: "account.code" }, status()] },
  fixedAssets: {
    title: "tab.fixedAssets", view: "accounting.view", model: "fixedAsset", include: { equipment: true }, search: ["assetCode", "assetName", "equipment.code", "equipment.nameKh"], date: "acquisitionDate", filters: [{ name: "status", prefix: "status", values: ["ACTIVE", "FULLY_DEPRECIATED", "DISPOSED"], where: (v) => ({ assetStatus: v }) }], order: [{ assetCode: "asc" }], href: (r) => `/equipment/${r.equipmentId}`,
    columns: [code("assetCode"), { key: "assetName", get: (r, { t }) => t.nameOf(r.equipment) || r.assetName, sort: "assetName" }, date("acquisitionDate"), money("acquisitionCost"), num("usefulLifeMonths"), money("residualValue", undefined, { minor: true }), money("accumulatedDepreciation"), money("bookValue", (r) => D(r.acquisitionCost).minus(r.accumulatedDepreciation).toNumber(), { sort: false }), status("assetStatus")],
  },
  approvals: {
    title: "nav.approvals", view: "edit_request.create", model: "approvalRequest", include: { submittedBy: true, approvedBy: true }, search: ["referenceNo", "summary", "submittedBy.name"], date: "submittedAt",
    filters: [equals("status", "status", ["PENDING", "APPROVED", "REJECTED", "CANCELLED"]), { name: "referenceType", label: "f.type", prefix: "doc", values: Object.keys(DOCS), where: (v) => ({ referenceType: v }) }], order: [{ status: "asc" }, { submittedAt: "desc" }], href: (r) => `/approvals/${r.id}`, alert: (r) => r.status === "PENDING",
    columns: [code("referenceNo"), { key: "type", get: (r, { t }) => t(`doc.${r.referenceType}`), sort: "referenceType" }, { key: "summary", sort: "summary" }, money("amount", undefined, { total: false }), { key: "submittedBy", get: (r) => r.submittedBy.name, sort: "submittedBy.name" }, { key: "submittedAt", type: "datetime" }, { key: "decidedBy", get: (r) => r.approvedBy?.name, sort: "approvedBy.name" }, status()],
  },
  editRequests: {
    title: "tab.editRequests", view: "edit_request.create", model: "editRequest", include: { createdBy: true }, search: ["docNo", "entityLabel", "reason", "createdBy.name"], date: "docDate", filters: [equals("status", "status", ["PENDING", "APPROVED", "REJECTED", "CANCELLED"])], order: [{ docNo: "desc" }], href: (r) => `/approvals/edit-requests/${r.id}`, alert: (r) => r.status === "PENDING",
    columns: [code(), date("docDate"), { key: "type", get: (r, { t }) => t(`requestKind.${r.requestKind}`), sort: "requestKind" }, { key: "record", get: (r, { t }) => `${t(t.has(`master.${r.entityType}`) ? `master.${r.entityType}` : `doc.${r.entityType}`)}: ${r.entityLabel}`, sort: "entityLabel" }, { key: "reason" }, maker, status()],
  },
  auditLogs: {
    title: "nav.audit", view: "audit.view", model: "auditLog", include: { user: true }, search: ["entityLabel", "user.name", "action", "ipAddress"], date: "createdAt",
    filters: [equals("action", "action", ["CREATE", "UPDATE", "DELETE", "SUBMIT", "APPROVED", "OVERRIDE_APPROVED", "REJECTED", "CANCEL", "REVERSE", "LOGIN", "LOGIN_FAILED", "IMPORT", "EXPORT", "BACKUP", "RESTORE", "CLOSE", "REOPEN"]), { name: "userId", label: "f.user", where: (v) => (isUuid(v) ? { userId: v } : {}) }], order: [{ createdAt: "desc" }], href: (r) => `/audit-logs/${r.id}`,
    columns: [{ key: "createdAt", type: "datetime", label: "f.time" }, { key: "user", get: (r) => r.user?.name, sort: "user.name" }, { key: "action", get: (r, { t }) => t(`action.${r.action}`) }, { key: "entityType", get: (r, { t }) => entityName(t, r.entityType) }, { key: "record", get: (r) => r.entityLabel, sort: "entityLabel" }, { key: "ipAddress", minor: true }],
  },
  exchangeRates: { title: "tab.rates", view: "purchase.view", model: "exchangeRate", search: [], date: "effectiveDate", order: [{ effectiveDate: "desc" }], columns: [date("effectiveDate"), { key: "baseCurrency", get: () => "1 USD", sort: false }, num("rate"), { key: "targetCurrency" }] },

  GOODS_RECEIPT: docs("GOODS_RECEIPT", [supplier, { key: "supplierInvoiceNo" }, { key: "purchaseOrderId", type: "code", get: (r) => r.purchaseOrder?.docNo, sort: "purchaseOrder.docNo", minor: true }, count, money("total", (r) => D(r.total).div(r.exchangeRate).toDecimalPlaces(2).toNumber(), { sort: false })], { include: { supplier: true, purchaseOrder: true, _count: { select: { items: true } } }, search: ["supplier.name", "supplierInvoiceNo", "purchaseOrder.docNo"], filters: [byId("supplierId", "supplier")] }),
  STOCK_ISSUE: docs("STOCK_ISSUE", [project, { key: "site", minor: true }, { key: "receiverName" }, { key: "purpose", minor: true }, count], { include: { project: true, _count: { select: { items: true } } }, search: ["receiverName", "requestedBy", "site", "purpose", "project.nameKh", "project.nameEn"], filters: [byId("projectId", "project")] }),
  EQUIPMENT_RETURN: docs("EQUIPMENT_RETURN", [{ key: "equipment", get: (r) => r.items.map((i: R) => i.equipment.code).join(", "), sort: false }, { key: "returnedBy" }, { key: "receivedBy" }], { include: { items: { include: { equipment: true } } }, search: ["returnedBy", "receivedBy"] }),
  STOCK_RESERVATION: withStatuses(docs("STOCK_RESERVATION", [project, { key: "requestedBy" }, date("requiredDate"), date("expiryDate"), count], { include: { project: true, _count: { select: { items: true } } }, search: ["requestedBy", "project.nameKh", "project.nameEn"], filters: [byId("projectId", "project")] }), ["DRAFT", "PENDING", "APPROVED", "PARTIALLY_ISSUED", "FULFILLED", "REJECTED", "CANCELLED", "EXPIRED"]),
  STOCK_ADJUSTMENT: docs("STOCK_ADJUSTMENT", [{ key: "reason" }, count], { include: { _count: { select: { items: true } } }, search: ["reason"] }),
  STOCK_COUNT: docs("STOCK_COUNT", [{ key: "countedBy" }, count], { include: { _count: { select: { items: true } } }, search: ["countedBy"] }),
  STOCK_TRANSFER: docs("STOCK_TRANSFER", [{ key: "toLocationId", get: (r) => r.toLocation.binCode, sort: "toLocation.binCode" }, { key: "reason" }, count], { include: { toLocation: true, _count: { select: { items: true } } }, search: ["reason", "toLocation.binCode"] }),
  OPENING_STOCK: docs("OPENING_STOCK", [count, { key: "notes" }], { include: { _count: { select: { items: true } } }, search: ["notes"] }),
  PURCHASE_REQUEST: docs("PURCHASE_REQUEST", [project, date("requiredDate"), count], { include: { project: true, _count: { select: { items: true } } }, search: ["project.nameKh", "project.nameEn"], filters: [byId("projectId", "project")] }),
  PURCHASE_ORDER: withStatuses(docs("PURCHASE_ORDER", [supplier, date("expectedDate"), num("ordered", (r) => sumOf(r.items, "quantity"), { sort: false }), num("receivedQty", (r) => sumOf(r.items, "receivedQty"), { sort: false }), money("total", (r) => D(r.total).div(r.exchangeRate).toDecimalPlaces(2).toNumber(), { sort: false })], { include: { supplier: true, items: { select: { quantity: true, receivedQty: true } } }, search: ["supplier.name"], filters: [byId("supplierId", "supplier")] }), ["DRAFT", "PENDING", "APPROVED", "PARTIALLY_RECEIVED", "RECEIVED", "REJECTED", "CANCELLED"]),
  SUPPLIER_PAYMENT: docs("SUPPLIER_PAYMENT", [{ key: "supplierId", get: (r) => r.supplierInvoice.supplier.name, sort: "supplierInvoice.supplier.name" }, { key: "invoiceNo", type: "code", get: (r) => r.supplierInvoice.invoiceNo, sort: "supplierInvoice.invoiceNo" }, { key: "paymentMethod", get: (r, { t }) => t(`paymentMethod.${r.paymentMethod}`) }, { key: "cashAccountId", get: (r) => r.cashAccount.name, sort: "cashAccount.name", minor: true }, money("baseAmount")], { include: { supplierInvoice: { include: { supplier: true } }, cashAccount: true }, search: ["supplierInvoice.supplier.name", "supplierInvoice.invoiceNo", "referenceNo"], filters: [{ ...byId("supplierId", "supplier"), where: (v) => (isUuid(v) ? { supplierInvoice: { supplierId: v } } : {}) }] }),
  PURCHASE_RETURN: docs("PURCHASE_RETURN", [{ key: "receiptId", type: "code", get: (r) => r.receipt.docNo, sort: "receipt.docNo" }, { key: "supplierId", get: (r) => r.receipt.supplier.name, sort: "receipt.supplier.name" }, { key: "reason" }, money("total")], { include: { receipt: { include: { supplier: true } } }, search: ["receipt.docNo", "receipt.supplier.name", "reason"] }),
  MAINTENANCE: docs("MAINTENANCE", [{ key: "equipmentCode", type: "code", get: (r) => r.equipment.code, sort: "equipment.code" }, named("equipmentName", "equipment"), { key: "maintenanceType", get: (r, { t }) => t(`maintenanceType.${r.maintenanceType}`) }, { key: "problem" }, { key: "provider", minor: true }, date("nextServiceDate"), money("repairCost")], { include: { equipment: true }, search: ["equipment.code", "equipment.nameKh", "equipment.nameEn", "problem", "provider"], filters: [equals("maintenanceType", "maintenanceType", ["REPAIR", "PREVENTIVE", "INSPECTION"])] }),
  EXPENSE: docs("EXPENSE", [named("expenseCategory", "category"), { key: "description" }, project, money("baseAmount")], { include: { category: true, project: true }, search: ["description", "category.nameKh", "category.nameEn", "supplier.name"], filters: [{ ...byId("categoryId", "expenseCategory", "f.expenseCategory") }, byId("projectId", "project")] }),
  JOURNAL_ENTRY: withStatuses(docs("JOURNAL_ENTRY", [{ key: "description" }, { key: "type", get: (r, { t }) => t(`doc.${r.referenceType}`), sort: "referenceType" }, code("referenceNo"), money("amount", (r) => sumOf(r.items, "baseDebit"), { sort: false })], { include: { items: { select: { baseDebit: true } } }, search: ["description", "referenceNo"], filters: [{ name: "referenceType", label: "f.type", prefix: "doc", values: ["GOODS_RECEIPT", "STOCK_ISSUE", "SUPPLIER_PAYMENT", "PURCHASE_RETURN", "STOCK_ADJUSTMENT", "STOCK_COUNT", "OPENING_STOCK", "MAINTENANCE", "EXPENSE", "CUSTOMER_INVOICE", "CUSTOMER_PAYMENT", "ASSET_DISPOSAL", "DEPRECIATION", "JOURNAL_ENTRY"], where: (v) => ({ referenceType: v }) }] }), ["DRAFT", "PENDING", "POSTED", "REJECTED", "CANCELLED", "REVERSED"]),
  CUSTOMER_INVOICE: docs("CUSTOMER_INVOICE", [{ key: "customerName" }, { key: "customerPhone", minor: true }, date("dueDate"), money("total"), money("paid"), money("balance"), { key: "paymentStatus", type: "status", get: (r) => (r.status === "APPROVED" ? r.paymentStatus : null), sort: "paymentStatus" }], { search: ["customerName", "customerPhone"], filters: [byId("customerId", "customer"), equals("paymentStatus", "payStatus", ["UNPAID", "PARTIAL", "PAID"])] }),
  CUSTOMER_PAYMENT: docs("CUSTOMER_PAYMENT", [{ key: "customerName", get: (r) => r.receivable.customerName, sort: "receivable.customerName" }, { key: "receivableId", type: "code", get: (r) => r.receivable.docNo, sort: "receivable.docNo" }, { key: "paymentMethod", get: (r, { t }) => t(`paymentMethod.${r.paymentMethod}`) }, { key: "cashAccountId", get: (r) => r.cashAccount.name, sort: "cashAccount.name" }, money("baseAmount")], { include: { receivable: true, cashAccount: true }, search: ["receivable.customerName", "receivable.docNo", "referenceNo"], filters: [{ ...byId("customerId", "customer"), where: (v) => (isUuid(v) ? { receivable: { customerId: v } } : {}) }] }),
  ASSET_DISPOSAL: docs("ASSET_DISPOSAL", [{ key: "equipmentCode", type: "code", get: (r) => r.equipment.code, sort: "equipment.code" }, named("equipmentName", "equipment"), { key: "reason" }, money("proceeds")], { include: { equipment: true }, search: ["equipment.code", "equipment.nameKh", "equipment.nameEn", "reason"] }),
};

export type ListKey = keyof typeof LISTS;
export const isListKey = (k: string) => Object.hasOwn(LISTS, k);
/** Which master list a page of basic records shows, and the other way round. */
export const MASTER_OF: Record<string, keyof typeof MASTERS> = { materials: "material", equipment: "equipment", suppliers: "supplier", customers: "customer", projects: "project", categories: "category", units: "unit", locations: "location", accounts: "account", cashAccounts: "cashAccount", expenseCategories: "expenseCategory", exchangeRates: "exchangeRate" };

export const entityName = (t: T, type: string) => t(t.has(`master.${type}`) ? `master.${type}` : t.has(`doc.${type}`) ? `doc.${type}` : `entity.${type}`);
const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
function sumOf(rows: R[], key: string) {
  return rows.reduce((a, r) => a.plus(r[key]), D(0)).toNumber();
}
const nest = (path: string, value: unknown) => path.split(".").reduceRight<unknown>((v, k) => ({ [k]: v }), value) as object;

export const PAGE_SIZES = [20, 50, 100];

/** One engine for every list: search, filters, dates, sorting and pages, the same on screen, on paper and in Excel. */
export async function runList(key: string, params: ListParams, ctx: Ctx, options: { all?: number; where?: object; pageSize?: number } = {}): Promise<ListResult> {
  const def = Object.hasOwn(LISTS, key) ? LISTS[key] : null;
  if (!def) throw new AppError("NOT_FOUND");
  if (!can(ctx.user, def.view)) throw new AppError("FORBIDDEN");
  const and: object[] = [def.base ?? {}, options.where ?? {}];
  // People without the right to approve see only what they sent themselves.
  if ((key === "approvals" || key === "editRequests") && !can(ctx.user, "approval.decide")) and.push(key === "approvals" ? { submittedById: ctx.user.id } : { createdById: ctx.user.id });
  const q = params.q?.trim().slice(0, 100);
  for (const word of q ? q.split(/\s+/).slice(0, 5) : []) if (def.search.length) and.push({ OR: def.search.map((p) => nest(p, { contains: word, mode: "insensitive" })) });
  for (const f of def.filters ?? []) {
    const v = params[f.name];
    if (v && (!f.values || f.values.includes(v))) and.push(await f.where(v));
  }
  if (def.date) {
    const stamp = /At$/.test(def.date);
    // Moments are cut at midnight in Cambodia, plain dates have no hour.
    const edge = (d: string, days: number) => new Date(toDate(d).getTime() + days * 86_400_000 - (stamp ? 7 * 3_600_000 : 0));
    const range = { ...(isIsoDate(params.from) && { gte: edge(params.from, 0) }), ...(isIsoDate(params.to) && { lt: edge(params.to, 1) }) };
    if (Object.keys(range).length) and.push(nest(def.date, range));
  }
  const where = { AND: and };
  const visible = def.columns.filter((c) => !c.cost || can(ctx.user, "cost.view"));
  const sortCol = visible.find((c) => c.key === params.sort && c.sort !== false);
  const orderBy = sortCol ? [nest((sortCol.sort as string) ?? sortCol.key, params.dir === "desc" ? "desc" : "asc"), { id: "asc" }] : [...def.order, { id: "asc" }];
  const pageSize = options.all ?? options.pageSize ?? (PAGE_SIZES.includes(Number(params.size)) ? Number(params.size) : PAGE_SIZES[0]);
  const table = model(prisma, def.model);
  const total: number = await table.count({ where });
  const page = options.all ? 1 : Math.min(Math.max(1, Math.floor(Number(params.page)) || 1), Math.max(1, Math.ceil(total / pageSize)));
  const found: R[] = await table.findMany({ where, include: def.include, orderBy, take: pageSize, skip: (page - 1) * pageSize });

  const read = (c: Col, r: R): Cell => {
    const v = c.get ? c.get(r, ctx) : r[c.key];
    if (v === null || v === undefined || v === "") return null;
    if (v instanceof Date) return c.type === "datetime" ? v.toISOString() : iso(v);
    if (c.type === "number" || c.type === "money") return Number(v.toString());
    return String(v);
  };
  const rows: Row[] = found.map((r) => ({ id: r.id, href: def.href?.(r), alert: def.alert?.(r) || undefined, cells: Object.fromEntries(visible.map((c) => [c.key, read(c, r)])) }));
  if (visible.some((c) => c.type === "image")) await addImages(MASTER_OF[key], rows);
  const summed = visible.filter((c) => c.total);
  const columns: Column[] = visible.map((c) => ({ key: c.key, label: ctx.t(c.label ?? `f.${c.key}`), type: c.type ?? "text", sortable: c.sort !== false, minor: c.minor, total: c.total }));
  return { key, title: ctx.t(def.title), columns, rows, total, page, pageSize, totals: summed.length && rows.length ? Object.fromEntries(summed.map((c) => [c.key, sumOf(rows.map((r) => ({ v: r.cells[c.key] ?? 0 })), "v")])) : undefined };
}

async function addImages(entityType: string, rows: Row[]) {
  const pictures = await prisma.attachment.findMany({ where: { entityType, entityId: { in: rows.map((r) => r.id) }, mimeType: { startsWith: "image/" } }, orderBy: { createdAt: "asc" }, select: { id: true, entityId: true } });
  for (const r of rows) r.cells.image = pictures.find((p) => p.entityId === r.id)?.id ?? null;
}

export async function listFilters(key: string, ctx: Ctx): Promise<{ filters: Filter[]; hasDate: boolean; hasSearch: boolean }> {
  const def = LISTS[key];
  const filters = await Promise.all(
    (def.filters ?? []).filter((f) => !f.values || f.values.length).map(async (f): Promise<Filter> => ({
      name: f.name,
      label: ctx.t(f.label ?? `f.${f.name}`),
      lookup: f.lookup,
      options: f.values ? f.values.map((v) => ({ value: v, label: ctx.t(`${f.prefix}.${v}`) })) : f.name === "userId" ? (await prisma.user.findMany({ orderBy: { name: "asc" } })).map((u) => ({ value: u.id, label: u.name })) : undefined,
    })),
  );
  return { filters, hasDate: !!def.date, hasSearch: def.search.length > 0 };
}
export const listTitle = (key: string) => LISTS[key].title;
