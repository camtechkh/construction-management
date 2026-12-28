/** Shared by the browser and the server: what a form asks for and how it is checked. */
export type LookupKey =
  | "material" | "equipment" | "equipmentAvailable" | "equipmentInStore" | "supplier" | "customer" | "project" | "category" | "materialCategory" | "equipmentCategory"
  | "unit" | "location" | "purchaseRequest" | "purchaseOrder" | "goodsReceipt" | "receiptItem" | "reservation" | "supplierInvoice" | "customerInvoice"
  | "assignment" | "cashAccount" | "expenseCategory" | "account" | "accountAny";

export type FieldDef = {
  name: string;
  type: "text" | "textarea" | "number" | "integer" | "date" | "select" | "lookup" | "checkbox" | "accessories";
  /** Translation key; "f.<name>" when left out. */
  label?: string;
  required?: boolean;
  /** Choices of a select: the translation prefix and its values. */
  options?: { prefix: string; values: readonly string[] };
  lookup?: LookupKey;
  default?: string | boolean;
  /** Only asked for when another field has one of these values ("" means empty). */
  showIf?: { field: string; in: string[] };
  /** Picking a value fills in the rest of the document from it. */
  prefill?: boolean;
  /** Decimal places for numbers. */
  places?: number;
  /** Zero is refused. */
  positive?: boolean;
  hint?: string;
  wide?: boolean;
  max?: number;
  /** Kept on the document but not shown on the form. */
  hidden?: boolean;
  /** Needs the cost.view permission to be seen in lists; always editable on the form that has it. */
  width?: string;
};

export type DocKey =
  | "PURCHASE_REQUEST" | "PURCHASE_ORDER" | "GOODS_RECEIPT" | "SUPPLIER_PAYMENT" | "PURCHASE_RETURN" | "STOCK_ISSUE" | "EQUIPMENT_RETURN"
  | "STOCK_RESERVATION" | "STOCK_ADJUSTMENT" | "STOCK_COUNT" | "STOCK_TRANSFER" | "OPENING_STOCK" | "MAINTENANCE" | "EXPENSE" | "JOURNAL_ENTRY"
  | "CUSTOMER_INVOICE" | "CUSTOMER_PAYMENT" | "ASSET_DISPOSAL" | "EDIT_REQUEST";

import type { Permission } from "@/lib/permissions";

export type DocDef = {
  key: DocKey;
  model: string;
  prefix: string;
  route: string;
  view: Permission;
  create: Permission;
  fields: FieldDef[];
  items?: FieldDef[];
  /** Money columns shown under the lines. */
  totals?: string[];
  /** Runs on the form to show a live total: which line fields make it. The server always recalculates. */
  lineTotal?: { price: string };
  reversible?: boolean;
  signatures: string[];
};

export type MasterKey =
  | "material" | "equipment" | "supplier" | "customer" | "project" | "category" | "unit" | "location" | "warehouse" | "account" | "cashAccount" | "expenseCategory"
  | "accessory" | "projectMember" | "projectBudget" | "exchangeRate";

export type MasterDef = {
  key: MasterKey;
  model: string;
  prefix?: string;
  route?: string;
  view: Permission;
  create: Permission | null;
  fields: FieldDef[];
  /** Field that ties the record to its owner, such as the project of a member. */
  parent?: string;
};
