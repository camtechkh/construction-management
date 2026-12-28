import type { DocDef } from "@/types/defs";
import { currencyFields, equipmentLine, itemType, material, quantity } from "@/modules/shared/fields";

export const PURCHASE_REQUEST: DocDef = {
  key: "PURCHASE_REQUEST", model: "purchaseRequest", prefix: "PR", route: "/purchases/requests", view: "purchase.view", create: "purchase.create",
  fields: [
    { name: "docDate", type: "date", required: true },
    { name: "projectId", type: "lookup", lookup: "project" },
    { name: "requiredDate", type: "date" },
    { name: "notes", type: "textarea", wide: true },
  ],
  items: [itemType, material, ...equipmentLine.filter((f) => f.name !== "condition"), quantity, { name: "estimatedCost", type: "number", places: 4, default: "0" }],
  lineTotal: { price: "estimatedCost" }, signatures: ["sign.requester", "sign.manager"],
};

export const PURCHASE_ORDER: DocDef = {
  key: "PURCHASE_ORDER", model: "purchaseOrder", prefix: "PO", route: "/purchases/orders", view: "purchase.view", create: "purchase.create",
  fields: [
    { name: "purchaseRequestId", type: "lookup", lookup: "purchaseRequest", prefill: true },
    { name: "supplierId", type: "lookup", lookup: "supplier", required: true },
    { name: "docDate", type: "date", required: true },
    { name: "expectedDate", type: "date" },
    ...currencyFields,
    { name: "notes", type: "textarea", wide: true },
  ],
  items: [
    itemType, material, ...equipmentLine.filter((f) => f.name !== "condition"), quantity,
    { name: "unitCost", type: "number", places: 4, required: true },
    { name: "discount", type: "number", places: 2, default: "0" },
    { name: "tax", type: "number", places: 2, default: "0" },
  ],
  lineTotal: { price: "unitCost" }, totals: ["subtotal", "discount", "tax", "total"], signatures: ["sign.preparer", "sign.manager", "sign.supplier"],
};

export const PURCHASE_RETURN: DocDef = {
  key: "PURCHASE_RETURN", model: "purchaseReturn", prefix: "PRT", route: "/purchases/returns", view: "purchase.view", create: "purchase.create",
  fields: [
    { name: "receiptId", type: "lookup", lookup: "goodsReceipt", required: true, prefill: true },
    { name: "docDate", type: "date", required: true },
    { name: "reason", type: "text", required: true, wide: true, max: 300 },
    { name: "refundAccountId", type: "lookup", lookup: "cashAccount", hint: "hint.refund" },
    { name: "notes", type: "textarea", wide: true },
  ],
  items: [
    { name: "receiptItemId", type: "text", hidden: true, required: true },
    itemType, material,
    { name: "equipmentId", type: "lookup", lookup: "equipmentInStore", required: true, showIf: { field: "itemType", in: ["EQUIPMENT"] } },
    { ...quantity, showIf: { field: "itemType", in: ["MATERIAL"] } },
  ],
  totals: ["total"], signatures: ["sign.storekeeper", "sign.manager", "sign.supplier"],
};

export const SUPPLIER_PAYMENT: DocDef = {
  key: "SUPPLIER_PAYMENT", model: "supplierPayment", prefix: "PAY", route: "/purchases/payments", view: "purchase.view", create: "payment.create", reversible: true,
  fields: [
    { name: "supplierInvoiceId", type: "lookup", lookup: "supplierInvoice", required: true, prefill: true },
    { name: "docDate", type: "date", required: true },
    { name: "cashAccountId", type: "lookup", lookup: "cashAccount", required: true },
    { name: "paymentMethod", type: "select", options: { prefix: "paymentMethod", values: ["CASH", "BANK_TRANSFER", "CHEQUE", "KHQR"] }, default: "BANK_TRANSFER", required: true },
    ...currencyFields,
    { name: "amount", type: "number", places: 2, required: true, positive: true },
    { name: "referenceNo", type: "text", max: 60 },
    { name: "notes", type: "textarea", wide: true },
  ],
  totals: ["baseAmount"], signatures: ["sign.preparer", "sign.manager", "sign.supplier"],
};
