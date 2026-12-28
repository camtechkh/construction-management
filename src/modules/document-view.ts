import "server-only";
import { D, money } from "@/lib/calculations";
import { AppError } from "@/lib/errors";
import { can, type SessionUser } from "@/lib/permissions";
import { model, prisma } from "@/lib/prisma";
import type { T } from "@/lib/translate";
import { formatDate, formatDateTime, formatMoney, formatNumber } from "@/lib/utils";
import { isUuid } from "@/lib/validations";
import type { DocKey, FieldDef } from "@/types/defs";
import type { Column, ColumnType, Row } from "@/types/list";
import { DOCS } from "./documents";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type R = any;
type Item = [key: string, type: ColumnType, get?: (i: R, d: R, t: T) => string | number | null];

const itemName = (i: R, t: T) => {
  if (i.material) return `${i.material.code} ${t.nameOf(i.material)}`;
  if (i.equipment) return `${i.equipment.code} ${t.nameOf(i.equipment)}`;
  return [t.nameOf(i) || i.description, i.brand, i.model].filter(Boolean).join(" ");
};
const item: Item = ["item", "text", (i, _, t) => itemName(i, t)];
const unit: Item = ["unitId", "text", (i, _, t) => i.material?.unit.symbol ?? (i.itemType === "EQUIPMENT" ? t("unit.machine") : null)];
const cond = (key: string): Item => [key, "text", (i, _, t) => (i[key] ? t(`condition.${i[key]}`) : null)];
const times = (a: string, b: string): Item => ["amount", "money", (i) => money(D(i[a]).times(D(i[b]))).toNumber()];
const units: Item = ["detail", "text", (i, _, t) => [i.units?.map((u: R) => u.equipment.code).join(", ") || i.equipmentCode, i.serialNumbers, i.itemType === "EQUIPMENT" && i.condition && t(`condition.${i.condition}`), i.holder].filter(Boolean).join(" · ") || null];

const ITEMS: Partial<Record<DocKey, Item[]>> = {
  GOODS_RECEIPT: [item, units, ["quantity", "number"], unit, ["unitCost", "money"], ["discount", "money"], ["tax", "money"], ["total", "money"]],
  PURCHASE_ORDER: [item, ["quantity", "number"], ["receivedQty", "number"], unit, ["unitCost", "money"], ["discount", "money"], ["tax", "money"], ["total", "money"]],
  PURCHASE_REQUEST: [item, ["quantity", "number"], unit, ["estimatedCost", "money"], times("quantity", "estimatedCost")],
  PURCHASE_RETURN: [item, ["quantity", "number"], unit, ["unitCost", "money"], times("quantity", "unitCost")],
  STOCK_ISSUE: [item, ["accessoriesNote", "text"], ["quantity", "number"], unit, ["unitCost", "money"], times("quantity", "unitCost")],
  EQUIPMENT_RETURN: [item, ["issuedTo", "text", (i) => i.assignment.issuedTo], cond("conditionBefore"), cond("conditionAfter"), ["missingAccessories", "text"], ["damageDescription", "text"], ["repairRequired", "text", (i, _, t) => (i.repairRequired ? t("yes") : null)]],
  STOCK_RESERVATION: [item, ["quantity", "number"], ["approvedQty", "number"], ["issuedQty", "number"], unit],
  STOCK_ADJUSTMENT: [item, ["systemQty", "number"], ["physicalQty", "number"], ["difference", "number"], unit],
  STOCK_COUNT: [item, ["systemQty", "number"], ["countedQty", "number"], ["difference", "number", (i) => D(i.countedQty).minus(i.systemQty).toNumber()], unit],
  STOCK_TRANSFER: [item, ["fromLocationId", "text", (i) => i.fromLocation?.binCode ?? null]],
  OPENING_STOCK: [item, units, ["quantity", "number"], unit, ["unitCost", "money"], times("quantity", "unitCost")],
  JOURNAL_ENTRY: [["account", "text", (i, _, t) => `${i.account.code} ${t.nameOf(i.account)}`], ["description", "text"], ["projectId", "text", (i, _, t) => t.nameOf(i.project)], ["debit", "money", (i) => Number(i.baseDebit) || null], ["credit", "money", (i) => Number(i.baseCredit) || null]],
  CUSTOMER_INVOICE: [item, ["quantity", "number"], unit, ["unitPrice", "money"], ["total", "money"]],
};
const ITEM_INCLUDE: Partial<Record<DocKey, object>> = {
  GOODS_RECEIPT: { material: { include: { unit: true } }, units: { include: { equipment: true } } }, OPENING_STOCK: { material: { include: { unit: true } }, units: { include: { equipment: true } } },
  PURCHASE_ORDER: { material: { include: { unit: true } } }, PURCHASE_REQUEST: { material: { include: { unit: true } } }, STOCK_ADJUSTMENT: { material: { include: { unit: true } } }, CUSTOMER_INVOICE: { material: { include: { unit: true } } },
  EQUIPMENT_RETURN: { equipment: true, assignment: true }, JOURNAL_ENTRY: { account: true, project: true }, STOCK_TRANSFER: { material: { include: { unit: true } }, equipment: true, fromLocation: true },
};
const both = { material: { include: { unit: true } }, equipment: true };
// Costs are the business of those who may see them; what a user typed in themselves stays visible to them.
const COST_COLUMNS: Partial<Record<DocKey, string[]>> = { STOCK_ISSUE: ["unitCost", "amount"], PURCHASE_RETURN: ["unitCost", "amount"] };

const relationName = (r: R, t: T): string => (r.docNo && !r.code ? r.docNo : r.invoiceNo ? r.invoiceNo : r.binCode ? r.binCode : r.nameEn ? `${r.code ? `${r.code} ` : ""}${t.nameOf(r)}` : (r.name ?? ""));
export const LINKS: Record<string, string> = { purchaseOrderId: "/purchases/orders", purchaseRequestId: "/purchases/requests", receiptId: "/stock-in", reservationId: "/reservations", projectId: "/projects", supplierId: "/suppliers", equipmentId: "/equipment", receivableId: "/sales/invoices", customerId: "/sales/customers" };

export type HeaderRow = { label: string; value: string; href?: string };
export async function loadDocument(type: DocKey, id: string, user: SessionUser, t: T) {
  const def = DOCS[type];
  if (!can(user, def.view)) throw new AppError("FORBIDDEN");
  if (!isUuid(id)) throw new AppError("NOT_FOUND");
  const relations = def.fields.filter((f) => f.type === "lookup").map((f) => f.name.slice(0, -2));
  const doc: R = await model(prisma, def.model).findUnique({
    where: { id },
    include: { ...Object.fromEntries(relations.map((r) => [r, true])), createdBy: true, approvedBy: true, ...(def.items && { items: { include: ITEM_INCLUDE[type] ?? both } }) },
  });
  if (!doc) throw new AppError("NOT_FOUND");

  const value = (f: FieldDef): string => {
    const v = doc[f.name];
    if (v === null || v === undefined || v === "") return "";
    if (f.type === "lookup") return relationName(doc[f.name.slice(0, -2)], t);
    if (f.type === "date") return formatDate(v);
    if (f.type === "select") return t(`${f.options!.prefix}.${v}`);
    if (f.type === "number") return ["exchangeRate"].includes(f.name) ? formatNumber(v) : formatMoney(v, doc.currency ?? "USD");
    return String(v);
  };
  const header: HeaderRow[] = def.fields.filter((f) => !(f.name === "exchangeRate" && doc.currency !== "KHR") && !(def.totals?.includes(f.name))).map((f) => ({ label: t(f.label ?? `f.${f.name}`), value: value(f), href: LINKS[f.name] && doc[f.name] ? `${LINKS[f.name]}/${doc[f.name]}` : undefined })).filter((r) => r.value);
  if (type === "CUSTOMER_INVOICE") for (const k of ["customerPhone", "customerAddress"]) if (doc[k]) header.splice(1, 0, { label: t(`f.${k}`), value: doc[k] });
  // The cost of an issue is known once it is approved.
  const hidden = can(user, "cost.view") && !(type === "STOCK_ISSUE" && !doc.approvedById) ? [] : (COST_COLUMNS[type] ?? []);
  const columns: Column[] = (ITEMS[type] ?? []).filter(([k]) => !hidden.includes(k)).map(([key, ty]) => ({ key, label: t(`f.${key}`), type: ty }));
  const currency: string = doc.currency ?? "USD";
  const rows: Row[] = ((doc.items ?? []) as R[]).map((i) => ({ id: i.id, cells: Object.fromEntries((ITEMS[type] ?? []).map(([k, ty, get]) => { const v = get ? get(i, doc, t) : i[k]; return [k, v === null || v === undefined ? null : ty === "text" ? String(v) : Number(v)]; })) }));
  // A column nobody filled in only takes up space.
  const used = columns.filter((c) => c.key === "item" || numericType(c.type) || rows.some((r) => r.cells[c.key]));
  const totals = (def.totals ?? []).filter((k) => !(k === "baseAmount" && currency === "USD") && !(type === "PURCHASE_RETURN" && hidden.length)).map((k): [string, string] => [t(`f.${k}`), formatMoney(doc[k], ["paid", "balance", "baseAmount", "repairCost"].includes(k) ? "USD" : currency)]);
  if (type === "JOURNAL_ENTRY") for (const k of ["debit", "credit"]) totals.push([t(`f.${k}`), formatMoney(rows.reduce((a, r) => a.plus(D(r.cells[k] as number)), D(0)))]);
  if (type === "GOODS_RECEIPT" && currency === "KHR") totals.push([t("f.baseAmount"), formatMoney(D(doc.total).div(doc.exchangeRate).toDecimalPlaces(2))]);

  const [approvals, attachments, journals] = await Promise.all([
    prisma.approvalRequest.findMany({ where: { referenceType: type, referenceId: id }, include: { submittedBy: true, history: { include: { actionBy: true }, orderBy: { actionDate: "asc" } } }, orderBy: { submittedAt: "desc" } }),
    prisma.attachment.findMany({ where: { entityType: type, entityId: id }, orderBy: { createdAt: "asc" } }),
    can(user, "accounting.view") && type !== "JOURNAL_ENTRY" ? prisma.journalEntry.findMany({ where: { referenceType: type, referenceId: id }, orderBy: { docNo: "asc" } }) : [],
  ]);
  return {
    def, doc, header, columns: used, rows, totals, currency, approvals, journals: journals.map((j) => ({ id: j.id, docNo: j.docNo, status: j.status as string })), pending: approvals.find((a) => a.status === "PENDING") ?? null,
    attachments: attachments.map((a) => ({ id: a.id, fileName: a.fileName, mimeType: a.mimeType })),
    status: doc.status as string, statusKey: t.has(`status.${type}.${doc.status}`) ? `status.${type}.${doc.status}` : `status.${doc.status}`,
    made: `${doc.createdBy.name} · ${formatDateTime(doc.createdAt)}`, approved: doc.approvedBy ? `${doc.approvedBy.name} · ${formatDateTime(doc.approvedAt)}` : null,
  };
}
const numericType = (x: ColumnType) => x === "number" || x === "money";
export type LoadedDocument = Awaited<ReturnType<typeof loadDocument>>;

/** Next steps that follow from an approved document. */
export const NEXT: Partial<Record<DocKey, { type: DocKey; field: string; when: (d: R) => boolean }[]>> = {
  PURCHASE_REQUEST: [{ type: "PURCHASE_ORDER", field: "purchaseRequestId", when: (d) => d.status === "APPROVED" }],
  PURCHASE_ORDER: [{ type: "GOODS_RECEIPT", field: "purchaseOrderId", when: (d) => ["APPROVED", "PARTIALLY_RECEIVED"].includes(d.status) }],
  GOODS_RECEIPT: [{ type: "PURCHASE_RETURN", field: "receiptId", when: (d) => d.status === "APPROVED" }],
  STOCK_RESERVATION: [{ type: "STOCK_ISSUE", field: "reservationId", when: (d) => ["APPROVED", "PARTIALLY_ISSUED"].includes(d.status) }],
  CUSTOMER_INVOICE: [{ type: "CUSTOMER_PAYMENT", field: "receivableId", when: (d) => d.status === "APPROVED" && D(d.balance).gt(0) }],
};
