import type { DocDef, FieldDef } from "@/types/defs";
import { CONDITIONS, currencyFields, equipmentLine, itemType, material, quantity } from "@/modules/shared/fields";

const equipmentPick = (lookup: FieldDef["lookup"]): FieldDef => ({ name: "equipmentId", type: "lookup", lookup, required: true, showIf: { field: "itemType", in: ["EQUIPMENT"] } });

export const GOODS_RECEIPT: DocDef = {
  key: "GOODS_RECEIPT", model: "goodsReceipt", prefix: "SIN", route: "/stock-in", view: "inventory.view", create: "stock_in.create", reversible: true,
  fields: [
    { name: "purchaseOrderId", type: "lookup", lookup: "purchaseOrder", prefill: true },
    { name: "supplierId", type: "lookup", lookup: "supplier", required: true },
    { name: "docDate", type: "date", required: true },
    { name: "supplierInvoiceNo", type: "text", max: 60 },
    { name: "cashAccountId", type: "lookup", lookup: "cashAccount", hint: "hint.receiptCash" },
    { name: "dueDate", type: "date", showIf: { field: "cashAccountId", in: [""] } },
    { name: "receivedBy", type: "text" },
    { name: "referenceNo", type: "text", max: 60 },
    ...currencyFields,
    { name: "notes", type: "textarea", wide: true },
  ],
  items: [
    { name: "purchaseOrderItemId", type: "text", hidden: true },
    itemType, material, ...equipmentLine,
    { name: "serialNumbers", type: "text", showIf: { field: "itemType", in: ["EQUIPMENT"] }, hint: "hint.serials", max: 2000 },
    quantity,
    { name: "unitCost", type: "number", places: 4, required: true },
    { name: "discount", type: "number", places: 2, default: "0" },
    { name: "tax", type: "number", places: 2, default: "0" },
  ],
  lineTotal: { price: "unitCost" }, totals: ["subtotal", "discount", "tax", "total"], signatures: ["sign.supplier", "sign.receiver", "sign.manager"],
};

export const STOCK_ISSUE: DocDef = {
  key: "STOCK_ISSUE", model: "stockIssue", prefix: "SOUT", route: "/stock-out", view: "inventory.view", create: "stock_out.create", reversible: true,
  fields: [
    { name: "reservationId", type: "lookup", lookup: "reservation", prefill: true },
    { name: "projectId", type: "lookup", lookup: "project" },
    { name: "docDate", type: "date", required: true },
    { name: "requestedBy", type: "text" },
    { name: "receiverName", type: "text", required: true },
    { name: "site", type: "text", hint: "hint.site" },
    { name: "expectedReturnDate", type: "date", hint: "hint.expectedReturn" },
    { name: "purpose", type: "text", wide: true, max: 300 },
    { name: "notes", type: "textarea", wide: true },
  ],
  items: [
    itemType, material, equipmentPick("equipmentAvailable"),
    { ...quantity, showIf: { field: "itemType", in: ["MATERIAL"] } },
    { name: "accessoriesNote", type: "text", showIf: { field: "itemType", in: ["EQUIPMENT"] } },
  ],
  signatures: ["sign.requester", "sign.receiver", "sign.storekeeper", "sign.manager"],
};

export const STOCK_RESERVATION: DocDef = {
  key: "STOCK_RESERVATION", model: "stockReservation", prefix: "RSV", route: "/reservations", view: "inventory.view", create: "reservation.create",
  fields: [
    { name: "projectId", type: "lookup", lookup: "project", required: true },
    { name: "docDate", type: "date", required: true },
    { name: "requestedBy", type: "text" },
    { name: "requiredDate", type: "date" },
    { name: "expiryDate", type: "date", hint: "hint.expiry" },
    { name: "notes", type: "textarea", wide: true },
  ],
  items: [itemType, material, equipmentPick("equipmentAvailable"), { ...quantity, showIf: { field: "itemType", in: ["MATERIAL"] } }],
  signatures: ["sign.requester", "sign.manager"],
};

export const STOCK_ADJUSTMENT: DocDef = {
  key: "STOCK_ADJUSTMENT", model: "stockAdjustment", prefix: "ADJ", route: "/adjustments", view: "inventory.view", create: "adjustment.create", reversible: true,
  fields: [
    { name: "docDate", type: "date", required: true },
    { name: "reason", type: "text", required: true, wide: true, max: 300 },
    { name: "notes", type: "textarea", wide: true },
  ],
  items: [{ ...material, showIf: undefined }, { name: "physicalQty", type: "number", places: 3, required: true }],
  signatures: ["sign.counter", "sign.manager"],
};

export const STOCK_COUNT: DocDef = {
  key: "STOCK_COUNT", model: "stockCount", prefix: "CNT", route: "/adjustments/counts", view: "inventory.view", create: "adjustment.create", reversible: true,
  fields: [
    { name: "docDate", type: "date", required: true },
    { name: "countedBy", type: "text", required: true },
    { name: "notes", type: "textarea", wide: true },
  ],
  items: [
    itemType, material, equipmentPick("equipmentInStore"),
    { name: "countedQty", type: "number", places: 3, required: true, hint: "hint.countEquipment" },
  ],
  signatures: ["sign.counter", "sign.manager"],
};

export const STOCK_TRANSFER: DocDef = {
  key: "STOCK_TRANSFER", model: "stockTransferRequest", prefix: "TRF", route: "/warehouse/transfers", view: "inventory.view", create: "adjustment.create",
  fields: [
    { name: "docDate", type: "date", required: true },
    { name: "toLocationId", type: "lookup", lookup: "location", required: true },
    { name: "reason", type: "text", wide: true, max: 300 },
    { name: "notes", type: "textarea", wide: true },
  ],
  items: [itemType, material, equipmentPick("equipmentInStore")],
  signatures: ["sign.requester", "sign.manager"],
};

export const OPENING_STOCK: DocDef = {
  key: "OPENING_STOCK", model: "openingStock", prefix: "OPN", route: "/warehouse/opening", view: "inventory.view", create: "opening.create", reversible: true,
  fields: [
    { name: "docDate", type: "date", required: true, label: "f.openingDate" },
    { name: "notes", type: "textarea", wide: true },
  ],
  items: [
    itemType, material, ...equipmentLine,
    { name: "equipmentCode", type: "text", showIf: { field: "itemType", in: ["EQUIPMENT"] }, hint: "hint.autoCode", max: 30 },
    { name: "serialNumbers", type: "text", showIf: { field: "itemType", in: ["EQUIPMENT"] }, hint: "hint.serials", max: 2000 },
    { name: "equipmentStatus", type: "select", options: { prefix: "status", values: ["AVAILABLE", "IN_USE", "UNDER_REPAIR", "DAMAGED"] }, default: "AVAILABLE", showIf: { field: "itemType", in: ["EQUIPMENT"] } },
    { name: "holder", type: "text", showIf: { field: "equipmentStatus", in: ["IN_USE"] } },
    { name: "projectId", type: "lookup", lookup: "project", showIf: { field: "equipmentStatus", in: ["IN_USE"] } },
    quantity,
    { name: "unitCost", type: "number", places: 4, required: true },
  ],
  lineTotal: { price: "unitCost" }, signatures: ["sign.storekeeper", "sign.manager"],
};

export { CONDITIONS };
