import type { DocDef, DocKey } from "@/types/defs";
import * as accounting from "./accounting/documents";
import * as equipment from "./equipment/documents";
import { GOODS_RECEIPT, OPENING_STOCK, STOCK_ADJUSTMENT, STOCK_COUNT, STOCK_ISSUE, STOCK_RESERVATION, STOCK_TRANSFER } from "./inventory/documents";
import * as purchasing from "./purchasing/documents";

const EDIT_REQUEST: DocDef = {
  key: "EDIT_REQUEST", model: "editRequest", prefix: "EDR", route: "/approvals/edit-requests", view: "edit_request.create", create: "edit_request.create",
  fields: [{ name: "docDate", type: "date" }, { name: "reason", type: "textarea", required: true }], signatures: [],
};

/** Every kind of document that goes through approval. */
export const DOCS: Record<DocKey, DocDef> = {
  GOODS_RECEIPT, STOCK_ISSUE, STOCK_RESERVATION, STOCK_ADJUSTMENT, STOCK_COUNT, STOCK_TRANSFER, OPENING_STOCK,
  ...equipment, ...purchasing, ...accounting, EDIT_REQUEST,
};
export const docByRoute = (route: string) => Object.values(DOCS).find((d) => d.route === route);
