import type { ApprovalAction, DocStatus, DocType, JournalStatus } from "@/generated/prisma/client";
import { D } from "@/lib/calculations";
import { AppError } from "@/lib/errors";
import { can, type SessionUser } from "@/lib/permissions";
import { model, type Tx } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { isoDate, today } from "@/lib/utils";
import { parseFields } from "@/lib/validations";
import { DOCS } from "@/modules/documents";
import type { Ctx, Doc, Handler } from "@/modules/handler";
import { HANDLERS } from "@/modules/handlers";
import type { DocKey } from "@/types/defs";
import { audit, type Actor } from "./audit.service";
import { openPeriod } from "./accounting.service";
import { applyEditRequest } from "./edit-request.service";
import { notify, notifyAdmins } from "./notification.service";
import { nextNumber } from "./numbering.service";

export type User = SessionUser & { ip?: string | null };
const actor = (u: User): Actor => ({ id: u.id, name: u.name, role: u.role, ip: u.ip });
const handler = (type: DocKey): Handler =>
  type === "EDIT_REQUEST" ? { summary: (d) => `${d.entityLabel}: ${d.reason}`.slice(0, 200), post: applyEditRequest } : HANDLERS[type];

/** The document, locked: approving, cancelling and reversing the same one can only happen one after another. */
export async function loadDoc(tx: Tx, type: DocKey, id: string): Promise<Doc> {
  const m = model(tx, DOCS[type].model);
  const found = await m.findUnique({ where: { id }, select: { id: true } });
  if (!found) throw new AppError("NOT_FOUND");
  await m.update({ where: { id }, data: { id } });
  return m.findUnique({ where: { id }, include: handler(type).include });
}

export type SaveInput = { type: DocKey; id?: string; header: unknown; items?: unknown[]; attachments?: string[] };

/** Saves a new document as a draft, or changes one that has not been approved. */
export async function saveDocument(tx: Tx, input: SaveInput, user: User) {
  const def = DOCS[input.type];
  if (!def || input.type === "EDIT_REQUEST") throw new AppError("NOT_FOUND");
  if (!can(user, def.create)) throw new AppError("FORBIDDEN");
  const h = handler(input.type);
  const c: Ctx = { tx, actor: actor(user) };
  const table = model(tx, def.model);

  const header: Doc = parseFields(def.fields, input.header);
  if (header.currency === "USD") header.exchangeRate = "1";
  if (isoDate(header.docDate) > today()) throw new AppError("DATE_FUTURE", { field: "@f.docDate" }, "docDate");
  let items: Doc[] = [];
  if (def.items) {
    const raw = input.items ?? [];
    if (!raw.length) throw new AppError("NO_LINES", {}, "items");
    if (raw.length > 500) throw new AppError("TOO_MANY_LINES", { max: 500 });
    items = raw.map((line, n) => parseFields(def.items!, line, `items.${n}.`, n + 1));
  }

  const old: Doc | null = input.id ? await loadDoc(tx, input.type, input.id) : null;
  if (old) {
    if (!["DRAFT", "REJECTED"].includes(old.status)) throw new AppError("NOT_EDITABLE");
    if (old.createdById !== user.id && user.role !== "ADMIN") throw new AppError("FORBIDDEN");
    Object.assign(header, { id: old.id }, input.type === "JOURNAL_ENTRY" && { referenceType: old.referenceType, referenceId: old.referenceId });
  }
  await h.prepare?.(c, header, items);
  delete header.id;
  const lines = def.items ? { items: { create: items.map((i) => connect(i)) } } : {};
  let doc: Doc;
  if (old) {
    if (def.items) await model(tx, `${itemModel(input.type)}`).deleteMany({ where: { parentId: old.id } });
    doc = await table.update({ where: { id: old.id }, data: { ...connect(header, true), status: "DRAFT", ...lines } });
    await audit(tx, c.actor, { action: "UPDATE", entityType: input.type, entityId: doc.id, label: doc.docNo, before: old, after: { ...header, items } });
  } else {
    doc = await table.create({ data: { docNo: await nextNumber(tx, def.prefix, header.docDate), ...connect(header), createdBy: { connect: { id: user.id } }, ...lines } });
    await h.created?.(c, doc);
    await audit(tx, c.actor, { action: "CREATE", entityType: input.type, entityId: doc.id, label: doc.docNo, after: { ...header, items } });
  }
  await linkAttachments(tx, input.attachments, input.type, doc.id, user.id);
  return doc as { id: string; docNo: string };
}

const itemModel = (type: DocKey) => (type === "STOCK_TRANSFER" ? "stockTransferItem" : type === "JOURNAL_ENTRY" ? "journalLine" : `${DOCS[type].model}Item`);

/** Turns supplierId: "x" into supplier: { connect: { id: "x" } }, which nested writes require. */
function connect(values: Doc, disconnect = false): Doc {
  
  return Object.fromEntries(
    Object.entries(values).flatMap(([k, v]) => {
      if (!k.endsWith("Id") || k === "referenceId") return [[k, v]];
      const relation = k.slice(0, -2);
      if (v) return [[relation, { connect: { id: v } }]];
      return disconnect ? [[relation, { disconnect: true }]] : [];
    }),
  );
}

export async function linkAttachments(tx: Tx, ids: string[] | undefined, entityType: string, entityId: string, userId: string) {
  if (ids?.length) await tx.attachment.updateMany({ where: { id: { in: ids }, uploadedById: userId, entityId: null }, data: { entityType, entityId } });
}

/** Sends a draft to the administrator. */
export async function submitDocument(tx: Tx, type: DocKey, id: string, user: User) {
  const def = DOCS[type];
  const h = handler(type);
  const doc = await loadDoc(tx, type, id);
  if (doc.createdById !== user.id && user.role !== "ADMIN") throw new AppError("FORBIDDEN");
  if (!["DRAFT", "REJECTED"].includes(doc.status)) throw new AppError("NOT_EDITABLE");
  await h.submit?.({ tx, actor: actor(user) }, doc);
  const amount = h.amount?.(doc);
  await model(tx, def.model).update({ where: { id }, data: { status: "PENDING" } });
  const approval = await tx.approvalRequest.create({
    data: {
      referenceType: type, referenceId: id, referenceNo: doc.docNo, summary: h.summary?.(doc) || null, amount: amount === undefined || amount === null ? null : D(amount as string), submittedById: user.id,
      history: { create: { action: "SUBMITTED", actionById: user.id } },
    },
  });
  await audit(tx, actor(user), { action: "SUBMIT", entityType: type, entityId: id, label: doc.docNo });
  await notifyAdmins(tx, { type: "APPROVAL", title: "note.approval", params: { doc: `@doc.${type}`, no: doc.docNo, name: user.name }, link: `/approvals/${approval.id}`, referenceType: type, referenceId: id }, user.id);
  return approval;
}

type Decision = { approvalId: string; approve: boolean; comment?: string; /** The administrator knowingly approves their own document. */ override?: boolean; approvedQty?: Record<string, string> };

/** Approves or rejects. All effects of an approval are saved together, or not at all. */
export async function decide(tx: Tx, d: Decision, user: User) {
  if (!can(user, "approval.decide")) throw new AppError("FORBIDDEN");
  await tx.$queryRaw`SELECT id::text FROM approval_requests WHERE id = ${d.approvalId}::uuid FOR UPDATE`;
  const approval = await tx.approvalRequest.findUnique({ where: { id: d.approvalId } });
  if (!approval) throw new AppError("NOT_FOUND");
  if (approval.status !== "PENDING") throw new AppError("ALREADY_DECIDED");
  const type = approval.referenceType as DocKey;
  const comment = d.comment?.trim().slice(0, 500) || null;
  const own = approval.submittedById === user.id;
  let action: ApprovalAction = d.approve ? "APPROVED" : "REJECTED";
  if (!d.approve && !comment) throw new AppError("REASON_NEEDED", {}, "comment");
  if (d.approve && own) {
    if (!(await getSettings(tx)).allowAdminOverride) throw new AppError("OWN_DOCUMENT");
    if (!d.override || !comment) throw new AppError("OVERRIDE_REASON", {}, "comment");
    action = "OVERRIDE_APPROVED";
  }
  const def = DOCS[type];
  const doc = await loadDoc(tx, type, approval.referenceId);
  if (doc.status !== "PENDING") throw new AppError("ALREADY_DECIDED");
  if (d.approve) await handler(type).post?.({ tx, actor: actor(user), approvedQty: d.approvedQty }, doc);
  const status: DocStatus | JournalStatus = !d.approve ? "REJECTED" : type === "JOURNAL_ENTRY" ? "POSTED" : "APPROVED";
  await model(tx, def.model).update({ where: { id: doc.id }, data: { status, ...(d.approve && { approvedById: user.id, approvedAt: new Date() }) } });
  await tx.approvalRequest.update({ where: { id: approval.id }, data: { status: d.approve ? "APPROVED" : "REJECTED", approvedById: user.id, approvedAt: new Date(), reason: comment, history: { create: { action, actionById: user.id, comment } } } });
  await audit(tx, actor(user), { action, entityType: type, entityId: doc.id, label: doc.docNo, after: { comment } });
  if (!own) await notify(tx, [approval.submittedById], { type: "DECISION", title: d.approve ? "note.approved" : "note.rejected", params: { doc: `@doc.${type}`, no: doc.docNo, comment: comment ?? "" }, link: type === "EDIT_REQUEST" ? "/approvals/edit-requests" : `${def.route}/${doc.id}`, referenceType: type, referenceId: doc.id });
  return { type, id: doc.id as string };
}

/** Withdraws a document that is not approved yet, or calls off an approved plan. */
export async function cancelDocument(tx: Tx, type: DocKey, id: string, reason: string, user: User) {
  const def = DOCS[type];
  const doc = await loadDoc(tx, type, id);
  const plan = ["PURCHASE_REQUEST", "PURCHASE_ORDER", "STOCK_RESERVATION"].includes(type) && ["APPROVED", "PARTIALLY_ISSUED"].includes(doc.status);
  if (!["DRAFT", "PENDING", "REJECTED"].includes(doc.status) && !plan) throw new AppError("NOT_CANCELLABLE");
  if (user.role !== "ADMIN" && (plan || doc.createdById !== user.id)) throw new AppError("FORBIDDEN");
  if (!reason.trim()) throw new AppError("REASON_NEEDED", {}, "comment");
  await handler(type).cancel?.({ tx, actor: actor(user) }, doc);
  await model(tx, def.model).update({ where: { id }, data: { status: "CANCELLED" } });
  const open = await tx.approvalRequest.findFirst({ where: { referenceType: type, referenceId: id, status: "PENDING" } });
  if (open) await tx.approvalRequest.update({ where: { id: open.id }, data: { status: "CANCELLED", reason, history: { create: { action: "CANCELLED", actionById: user.id, comment: reason } } } });
  await audit(tx, actor(user), { action: "CANCEL", entityType: type, entityId: id, label: doc.docNo, after: { reason } });
}

/** Undoes an approved document with opposite entries. Nothing already posted is changed or removed. */
export async function reverseDocument(tx: Tx, type: DocKey, id: string, reason: string, user: User) {
  if (!can(user, "approval.decide")) throw new AppError("FORBIDDEN");
  const h = handler(type);
  if (!DOCS[type].reversible || !h.reverse) throw new AppError("NOT_REVERSIBLE");
  if (!reason.trim()) throw new AppError("REASON_NEEDED", {}, "comment");
  const doc = await loadDoc(tx, type, id);
  if (doc.status !== (type === "JOURNAL_ENTRY" ? "POSTED" : "APPROVED") || doc.reversalOfId || (type === "JOURNAL_ENTRY" && doc.referenceType !== "JOURNAL_ENTRY")) throw new AppError("NOT_REVERSIBLE");
  await openPeriod(tx, new Date(`${today()}T00:00:00Z`));
  await h.reverse({ tx, actor: actor(user) }, doc);
  // The journal of a manual entry is marked by its own reversal.
  if (type !== "JOURNAL_ENTRY") await model(tx, DOCS[type].model).update({ where: { id }, data: { status: "REVERSED" } });
  await audit(tx, actor(user), { action: "REVERSE", entityType: type, entityId: id, label: doc.docNo, after: { reason } });
  if (doc.createdById !== user.id) await notify(tx, [doc.createdById], { type: "DECISION", title: "note.reversed", params: { doc: `@doc.${type}`, no: doc.docNo, comment: reason }, link: `${DOCS[type].route}/${id}` });
}

export type { DocType };
