import type { DocDef } from "@/types/defs";
import { currencyFields } from "@/modules/shared/fields";

export const EXPENSE: DocDef = {
  key: "EXPENSE", model: "expense", prefix: "EXP", route: "/accounting/expenses", view: "expense.create", create: "expense.create", reversible: true,
  fields: [
    { name: "categoryId", type: "lookup", lookup: "expenseCategory", required: true, label: "f.expenseCategory" },
    { name: "docDate", type: "date", required: true },
    { name: "description", type: "text", required: true, wide: true, max: 300 },
    { name: "projectId", type: "lookup", lookup: "project" },
    { name: "cashAccountId", type: "lookup", lookup: "cashAccount", hint: "hint.payFrom" },
    { name: "supplierId", type: "lookup", lookup: "supplier", showIf: { field: "cashAccountId", in: [""] }, hint: "hint.onCredit" },
    { name: "dueDate", type: "date", showIf: { field: "cashAccountId", in: [""] } },
    ...currencyFields,
    { name: "amount", type: "number", places: 2, required: true, positive: true },
    { name: "notes", type: "textarea", wide: true },
  ],
  totals: ["baseAmount"], signatures: ["sign.preparer", "sign.receiver", "sign.manager"],
};

export const JOURNAL_ENTRY: DocDef = {
  key: "JOURNAL_ENTRY", model: "journalEntry", prefix: "JV", route: "/accounting/journals", view: "accounting.view", create: "accounting.manage", reversible: true,
  fields: [
    { name: "docDate", type: "date", required: true },
    { name: "description", type: "text", required: true, wide: true, max: 300 },
    { name: "notes", type: "textarea", wide: true },
  ],
  items: [
    { name: "accountId", type: "lookup", lookup: "account", required: true, width: "wide" },
    { name: "description", type: "text" },
    { name: "projectId", type: "lookup", lookup: "project" },
    { name: "debit", type: "number", places: 2, default: "0" },
    { name: "credit", type: "number", places: 2, default: "0" },
    ...currencyFields,
  ],
  signatures: ["sign.accountant", "sign.manager"],
};

export const CUSTOMER_INVOICE: DocDef = {
  key: "CUSTOMER_INVOICE", model: "customerReceivable", prefix: "INV", route: "/sales/invoices", view: "sale.create", create: "sale.create", reversible: true,
  fields: [
    { name: "customerId", type: "lookup", lookup: "customer", required: true },
    { name: "docDate", type: "date", required: true },
    { name: "dueDate", type: "date" },
    { name: "projectId", type: "lookup", lookup: "project" },
    { name: "discount", type: "number", places: 2, default: "0" },
    { name: "tax", type: "number", places: 2, default: "0" },
    { name: "notes", type: "textarea", wide: true },
  ],
  items: [
    { name: "materialId", type: "lookup", lookup: "material", width: "wide", hint: "hint.saleLine" },
    { name: "description", type: "text", max: 300 },
    { name: "quantity", type: "number", places: 3, required: true, positive: true },
    { name: "unitPrice", type: "number", places: 4, required: true },
  ],
  lineTotal: { price: "unitPrice" }, totals: ["subtotal", "discount", "tax", "total", "paid", "balance"], signatures: ["sign.seller", "sign.customer"],
};

export const CUSTOMER_PAYMENT: DocDef = {
  key: "CUSTOMER_PAYMENT", model: "customerPayment", prefix: "RCT", route: "/sales/receipts", view: "sale.create", create: "sale.create", reversible: true,
  fields: [
    { name: "receivableId", type: "lookup", lookup: "customerInvoice", required: true, prefill: true },
    { name: "docDate", type: "date", required: true },
    { name: "cashAccountId", type: "lookup", lookup: "cashAccount", required: true },
    { name: "paymentMethod", type: "select", options: { prefix: "paymentMethod", values: ["CASH", "BANK_TRANSFER", "CHEQUE", "KHQR"] }, default: "CASH", required: true },
    ...currencyFields,
    { name: "amount", type: "number", places: 2, required: true, positive: true },
    { name: "referenceNo", type: "text", max: 60 },
    { name: "notes", type: "textarea", wide: true },
  ],
  totals: ["baseAmount"], signatures: ["sign.seller", "sign.customer"],
};
