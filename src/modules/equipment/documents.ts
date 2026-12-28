import type { DocDef } from "@/types/defs";

export const EQUIPMENT_RETURN: DocDef = {
  key: "EQUIPMENT_RETURN", model: "equipmentReturn", prefix: "RET", route: "/returns", view: "inventory.view", create: "return.create",
  fields: [
    { name: "docDate", type: "date", required: true, label: "f.returnDate" },
    { name: "returnedBy", type: "text" },
    { name: "receivedBy", type: "text", required: true, hint: "hint.inspector" },
    { name: "notes", type: "textarea", wide: true },
  ],
  items: [
    { name: "assignmentId", type: "lookup", lookup: "assignment", required: true, width: "wide" },
    { name: "conditionAfter", type: "select", options: { prefix: "condition", values: ["GOOD", "FAIR", "DAMAGED", "LOST"] }, required: true, default: "GOOD" },
    { name: "missingAccessories", type: "accessories" },
    { name: "damageDescription", type: "text", showIf: { field: "conditionAfter", in: ["DAMAGED", "LOST"] }, required: true, max: 500 },
    { name: "repairRequired", type: "checkbox", showIf: { field: "conditionAfter", in: ["GOOD", "FAIR"] } },
  ],
  signatures: ["sign.returner", "sign.inspector", "sign.manager"],
};

export const MAINTENANCE: DocDef = {
  key: "MAINTENANCE", model: "equipmentMaintenance", prefix: "MNT", route: "/maintenance", view: "inventory.view", create: "maintenance.create", reversible: true,
  fields: [
    { name: "equipmentId", type: "lookup", lookup: "equipment", required: true },
    { name: "docDate", type: "date", required: true, label: "f.dateReported" },
    { name: "maintenanceType", type: "select", options: { prefix: "maintenanceType", values: ["REPAIR", "PREVENTIVE", "INSPECTION"] }, default: "REPAIR", required: true },
    { name: "problem", type: "textarea", required: true, wide: true },
    { name: "projectId", type: "lookup", lookup: "project" },
    { name: "provider", type: "text" },
    { name: "repairStart", type: "date" },
    { name: "repairEnd", type: "date", hint: "hint.repairEnd" },
    { name: "laborCost", type: "number", places: 2, default: "0" },
    { name: "partsCost", type: "number", places: 2, default: "0" },
    { name: "cashAccountId", type: "lookup", lookup: "cashAccount", hint: "hint.payFrom" },
    { name: "supplierId", type: "lookup", lookup: "supplier", showIf: { field: "cashAccountId", in: [""] }, hint: "hint.onCredit" },
    { name: "result", type: "select", options: { prefix: "repairResult", values: ["REPAIRED", "NOT_REPAIRABLE"] } },
    { name: "nextServiceDate", type: "date" },
    { name: "warranty", type: "text" },
    { name: "notes", type: "textarea", wide: true },
  ],
  totals: ["repairCost"], signatures: ["sign.storekeeper", "sign.manager"],
};

export const ASSET_DISPOSAL: DocDef = {
  key: "ASSET_DISPOSAL", model: "assetDisposal", prefix: "DSP", route: "/accounting/disposals", view: "accounting.view", create: "accounting.manage",
  fields: [
    { name: "equipmentId", type: "lookup", lookup: "equipmentInStore", required: true },
    { name: "docDate", type: "date", required: true },
    { name: "reason", type: "text", required: true, wide: true, max: 300 },
    { name: "proceeds", type: "number", places: 2, default: "0", hint: "hint.proceeds" },
    { name: "cashAccountId", type: "lookup", lookup: "cashAccount" },
    { name: "notes", type: "textarea", wide: true },
  ],
  signatures: ["sign.accountant", "sign.manager"],
};
