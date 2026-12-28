import type { FieldDef, MasterDef, MasterKey } from "@/types/defs";
import { CONDITIONS, STATUS_FIELD } from "./shared/fields";

const names: FieldDef[] = [
  { name: "nameKh", type: "text", required: true },
  { name: "nameEn", type: "text", required: true },
];
const code: FieldDef = { name: "code", type: "text", hint: "hint.autoCode", max: 30 };

/** Lists the business keeps: staff may add to them, and ask the administrator to change them. */
export const MASTERS: Record<MasterKey, MasterDef> = {
  material: {
    key: "material", model: "material", prefix: "MAT", route: "/materials", view: "inventory.view", create: "master.create",
    fields: [
      code, ...names,
      { name: "categoryId", type: "lookup", lookup: "materialCategory", required: true },
      { name: "unitId", type: "lookup", lookup: "unit", required: true },
      { name: "brand", type: "text" },
      { name: "locationId", type: "lookup", lookup: "location" },
      { name: "minStock", type: "number", places: 3, default: "0" },
      { name: "reorderLevel", type: "number", places: 3, default: "0" },
      { name: "salePrice", type: "number", places: 4, default: "0" },
      STATUS_FIELD,
      { name: "description", type: "textarea", wide: true },
    ],
  },
  equipment: {
    key: "equipment", model: "equipment", prefix: "EQ", route: "/equipment", view: "inventory.view", create: null,
    fields: [
      { ...code, required: true, hint: undefined }, ...names,
      { name: "categoryId", type: "lookup", lookup: "equipmentCategory", required: true },
      { name: "brand", type: "text" },
      { name: "model", type: "text" },
      { name: "serialNumber", type: "text", max: 80 },
      { name: "purchaseDate", type: "date" },
      { name: "warrantyExpiry", type: "date" },
      { name: "supplierId", type: "lookup", lookup: "supplier" },
      { name: "locationId", type: "lookup", lookup: "location" },
      { name: "condition", type: "select", options: { prefix: "condition", values: CONDITIONS }, required: true, default: "GOOD" },
      { name: "description", type: "textarea", wide: true },
    ],
  },
  supplier: {
    key: "supplier", model: "supplier", prefix: "SUP", route: "/suppliers", view: "purchase.view", create: "master.create",
    fields: [
      code, { name: "name", type: "text", required: true, label: "f.supplierName" },
      { name: "contactPerson", type: "text" }, { name: "phone", type: "text", max: 40 }, { name: "email", type: "text" },
      { name: "taxNumber", type: "text", max: 40 }, STATUS_FIELD, { name: "address", type: "textarea", wide: true },
    ],
  },
  customer: {
    key: "customer", model: "customer", prefix: "CUS", route: "/sales/customers", view: "sale.create", create: "sale.create",
    fields: [
      code, { name: "name", type: "text", required: true, label: "f.customerName" },
      { name: "contactPerson", type: "text" }, { name: "phone", type: "text", max: 40 }, { name: "email", type: "text" },
      { name: "taxNumber", type: "text", max: 40 }, STATUS_FIELD, { name: "address", type: "textarea", wide: true },
    ],
  },
  project: {
    key: "project", model: "project", prefix: "PRJ", route: "/projects", view: "project.view", create: "master.create",
    fields: [
      code, ...names,
      { name: "customerName", type: "text" }, { name: "location", type: "text", label: "f.projectLocation" },
      { name: "managerName", type: "text" }, { name: "siteEngineer", type: "text" },
      { name: "startDate", type: "date" }, { name: "endDate", type: "date" },
      { name: "contractValue", type: "number", places: 2, default: "0" },
      { name: "projectStatus", type: "select", options: { prefix: "projectStatus", values: ["PLANNING", "ACTIVE", "ON_HOLD", "COMPLETED", "CANCELLED"] }, default: "ACTIVE", required: true },
      STATUS_FIELD, { name: "description", type: "textarea", wide: true },
    ],
  },
  category: {
    key: "category", model: "category", route: "/warehouse/categories", view: "inventory.view", create: "master.create",
    fields: [...names, { name: "categoryType", type: "select", options: { prefix: "itemType", values: ["MATERIAL", "EQUIPMENT"] }, required: true, default: "MATERIAL" }, { name: "parentId", type: "lookup", lookup: "category" }, STATUS_FIELD],
  },
  unit: { key: "unit", model: "unit", route: "/warehouse/units", view: "inventory.view", create: "master.create", fields: [...names, { name: "symbol", type: "text", required: true, max: 20 }, STATUS_FIELD] },
  location: {
    key: "location", model: "warehouseLocation", route: "/warehouse/locations", view: "inventory.view", create: "master.create",
    fields: [{ name: "binCode", type: "text", required: true, max: 30 }, { name: "zone", type: "text", required: true }, { name: "rack", type: "text" }, { name: "shelf", type: "text" }, STATUS_FIELD],
  },
  warehouse: {
    key: "warehouse", model: "warehouse", route: "/warehouse", view: "inventory.view", create: null,
    fields: [{ ...code, required: true, hint: undefined }, ...names, { name: "phone", type: "text", max: 40 }, { name: "address", type: "textarea", wide: true }],
  },
  account: {
    key: "account", model: "account", route: "/accounting/accounts", view: "accounting.view", create: "accounting.manage",
    fields: [
      { ...code, required: true, hint: undefined, max: 10 }, ...names,
      { name: "accountType", type: "select", options: { prefix: "accountType", values: ["ASSET", "LIABILITY", "EQUITY", "INCOME", "EXPENSE"] }, required: true, default: "EXPENSE" },
      { name: "parentId", type: "lookup", lookup: "accountAny" }, STATUS_FIELD,
    ],
  },
  cashAccount: {
    key: "cashAccount", model: "cashBankAccount", route: "/accounting/cash-bank", view: "accounting.view", create: "accounting.manage",
    fields: [
      { name: "name", type: "text", required: true }, { name: "accountId", type: "lookup", lookup: "account", required: true, hint: "hint.cashAccount" },
      { name: "currency", type: "select", options: { prefix: "currency", values: ["USD", "KHR"] }, default: "USD", required: true },
      { name: "bankName", type: "text" }, { name: "accountNumber", type: "text", max: 40 }, STATUS_FIELD,
    ],
  },
  expenseCategory: {
    key: "expenseCategory", model: "expenseCategory", route: "/accounting/expense-categories", view: "accounting.view", create: "accounting.manage",
    fields: [...names, { name: "accountId", type: "lookup", lookup: "account", required: true }, STATUS_FIELD],
  },
  accessory: {
    key: "accessory", model: "equipmentAccessory", view: "inventory.view", create: "master.create", parent: "equipmentId",
    fields: [{ name: "accessoryName", type: "text", required: true }, { name: "quantity", type: "integer", required: true, positive: true, default: "1" }, { name: "condition", type: "select", options: { prefix: "condition", values: CONDITIONS }, default: "GOOD", required: true }, STATUS_FIELD],
  },
  projectMember: {
    key: "projectMember", model: "projectMember", view: "project.view", create: "master.create", parent: "projectId",
    fields: [{ name: "userName", type: "text", required: true }, { name: "position", type: "text" }, { name: "phone", type: "text", max: 40 }, STATUS_FIELD],
  },
  projectBudget: {
    key: "projectBudget", model: "projectBudget", view: "accounting.view", create: "accounting.manage", parent: "projectId",
    fields: [
      { name: "budgetCategory", type: "select", options: { prefix: "budget", values: ["MATERIAL", "MAINTENANCE", "EXPENSE"] }, required: true, default: "MATERIAL" },
      { name: "budgetAmount", type: "number", places: 2, required: true, positive: true },
    ],
  },
  exchangeRate: {
    key: "exchangeRate", model: "exchangeRate", route: "/settings/exchange-rates", view: "purchase.view", create: "settings.manage",
    fields: [{ name: "effectiveDate", type: "date", required: true }, { name: "rate", type: "number", places: 4, required: true, positive: true, hint: "hint.rate" }],
  },
};
