import type { FieldDef } from "@/types/defs";

export const CONDITIONS = ["NEW", "GOOD", "FAIR", "DAMAGED"] as const;
export const STATUS_FIELD: FieldDef = { name: "status", type: "select", options: { prefix: "status", values: ["ACTIVE", "INACTIVE"] }, default: "ACTIVE", required: true };

export const itemType: FieldDef = { name: "itemType", type: "select", options: { prefix: "itemType", values: ["MATERIAL", "EQUIPMENT"] }, default: "MATERIAL", required: true };
export const material: FieldDef = { name: "materialId", type: "lookup", lookup: "material", required: true, showIf: { field: "itemType", in: ["MATERIAL"] }, width: "wide" };
export const quantity: FieldDef = { name: "quantity", type: "number", places: 3, required: true, positive: true };

const forEquipment = { field: "itemType", in: ["EQUIPMENT"] };
/** A machine that is not in the register yet: described on the line, registered on approval. */
export const equipmentLine: FieldDef[] = [
  { name: "nameKh", type: "text", required: true, showIf: forEquipment },
  { name: "nameEn", type: "text", required: true, showIf: forEquipment },
  { name: "categoryId", type: "lookup", lookup: "equipmentCategory", required: true, showIf: forEquipment },
  { name: "brand", type: "text", showIf: forEquipment },
  { name: "model", type: "text", showIf: forEquipment },
  { name: "condition", type: "select", options: { prefix: "condition", values: CONDITIONS }, default: "NEW", showIf: forEquipment },
];

export const currencyFields: FieldDef[] = [
  { name: "currency", type: "select", options: { prefix: "currency", values: ["USD", "KHR"] }, default: "USD", required: true },
  { name: "exchangeRate", type: "number", places: 4, required: true, positive: true, showIf: { field: "currency", in: ["KHR"] }, hint: "hint.rate" },
];
