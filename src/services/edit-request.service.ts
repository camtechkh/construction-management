import type { DocStatus } from "@/generated/prisma/client";
import { AppError } from "@/lib/errors";
import { can } from "@/lib/permissions";
import { model, type Tx } from "@/lib/prisma";
import { today, toDate } from "@/lib/utils";
import { parseFields } from "@/lib/validations";
import { DOCS } from "@/modules/documents";
import type { Ctx, Doc } from "@/modules/handler";
import { MASTERS } from "@/modules/masters";
import type { DocKey, MasterKey } from "@/types/defs";
import { cancelDocument, linkAttachments, reverseDocument, submitDocument, type User } from "./approval.service";
import { audit, changes, type Actor } from "./audit.service";
import { nextCode, nextNumber } from "./numbering.service";

const actor = (u: User): Actor => ({ id: u.id, name: u.name, role: u.role, ip: u.ip });

export const recordLabel = (r: Doc) => [r.code ?? r.binCode ?? r.docNo ?? r.periodName, r.nameKh ?? r.name ?? r.userName ?? r.accessoryName ?? r.budgetCategory].filter(Boolean).join(" ") || String(r.id).slice(0, 8);

async function requestChange(tx: Tx, v: { entityType: string; entityId: string; label: string; kind: "UPDATE" | "DELETE" | "REVERSE" | "CANCEL"; before?: unknown; after?: unknown; reason: string }, user: User) {
  if (!can(user, "edit_request.create")) throw new AppError("FORBIDDEN");
  if (!v.reason.trim()) throw new AppError("REASON_NEEDED", {}, "reason");
  if (await tx.editRequest.count({ where: { entityType: v.entityType, entityId: v.entityId, status: "PENDING" } })) throw new AppError("REQUEST_WAITING");
  const now = toDate(today());
  const r = await tx.editRequest.create({
    data: { docNo: await nextNumber(tx, DOCS.EDIT_REQUEST.prefix, now), docDate: now, entityType: v.entityType, entityId: v.entityId, entityLabel: v.label, requestKind: v.kind, oldData: (v.before ?? undefined) as object, proposedData: (v.after ?? undefined) as object, reason: v.reason.trim().slice(0, 500), createdById: user.id },
  });
  await submitDocument(tx, "EDIT_REQUEST", r.id, user);
  return { requested: true as const, no: r.docNo };
}

export type MasterInput = { key: MasterKey; id?: string; parentId?: string; values: unknown; reason?: string; attachments?: string[] };

/**
 * New records are saved at once. A change to a saved record is made directly by the
 * administrator only; from staff it becomes a request with the old and the new values.
 */
export async function saveMaster(tx: Tx, input: MasterInput, user: User): Promise<{ requested: boolean; id?: string; no?: string }> {
  const def = MASTERS[input.key];
  if (!def) throw new AppError("NOT_FOUND");
  const table = model(tx, def.model);
  const values = parseFields(def.fields, input.values) as Doc;
  if (input.id) {
    const old: Doc | null = await table.findUnique({ where: { id: input.id } });
    if (!old || !can(user, def.view)) throw new AppError("NOT_FOUND");
    if (def.prefix && !values.code) values.code = old.code;
    const diff = changes(old, values);
    if (!diff.keys.length) throw new AppError("NO_CHANGE");
    if (!can(user, "master.edit")) return requestChange(tx, { entityType: input.key, entityId: input.id, label: recordLabel(old), kind: "UPDATE", before: diff.before, after: diff.after, reason: input.reason ?? "" }, user);
    await updateMaster(tx, input.key, input.id, values, actor(user));
    return { requested: false, id: input.id };
  }
  if (!def.create || !can(user, def.create)) throw new AppError("FORBIDDEN");
  if (def.parent) {
    if (!input.parentId) throw new AppError("NOT_FOUND");
    values[def.parent] = input.parentId;
  }
  await checkMaster(tx, input.key, values);
  if (def.prefix) values.code = values.code ? await freeCode(tx, input.key, values.code) : await nextCode(tx, def.prefix, (code) => table.findUnique({ where: { code } }));
  if (["material", "supplier", "customer", "project"].includes(input.key)) values.createdById = user.id;
  if (input.key === "location") values.warehouseId = (await tx.warehouse.findFirstOrThrow()).id;
  const created = await table.create({ data: values });
  await linkAttachments(tx, input.attachments, input.key, created.id, user.id);
  await audit(tx, actor(user), { action: "CREATE", entityType: input.key, entityId: created.id, label: recordLabel(created), after: values });
  return { requested: false, id: created.id };
}

async function freeCode(tx: Tx, key: MasterKey, code: string) {
  if (await model(tx, MASTERS[key].model).findUnique({ where: { code } })) throw new AppError("CODE_USED", { code }, "code");
  return code;
}

async function checkMaster(tx: Tx, key: MasterKey, v: Doc, id?: string) {
  if (id && (v.parentId === id)) throw new AppError("OWN_PARENT", {}, "parentId");
  if (key === "project" && v.startDate && v.endDate && v.endDate < v.startDate) throw new AppError("DATE_ORDER", { field: "@f.endDate" }, "endDate");
  if (key === "cashAccount" && v.accountId) {
    const a = await tx.account.findUnique({ where: { id: v.accountId } });
    if (a?.accountType !== "ASSET" || ["1250", "1300", "1400", "1490"].includes(a.code)) throw new AppError("CASH_ACCOUNT_TYPE", {}, "accountId");
  }
  if (key === "account" && id) {
    const a = await tx.account.findUniqueOrThrow({ where: { id } });
    if (a.isSystem && (v.code !== a.code || v.accountType !== a.accountType || v.status !== "ACTIVE")) throw new AppError("SYSTEM_ACCOUNT", { code: a.code });
  }
}

export async function updateMaster(tx: Tx, key: MasterKey, id: string, values: Doc, by: Actor) {
  const table = model(tx, MASTERS[key].model);
  const old: Doc = await table.findUnique({ where: { id } });
  if (!old) throw new AppError("NOT_FOUND");
  const merged = { ...old, ...values };
  await checkMaster(tx, key, merged, id);
  if (values.code && values.code !== old.code) await freeCode(tx, key, values.code);
  const diff = changes(old, values);
  await table.update({ where: { id }, data: values });
  await audit(tx, by, { action: "UPDATE", entityType: key, entityId: id, label: recordLabel(old), before: diff.before, after: diff.after });
}

/** A record with history cannot be removed: the database refuses, and the user is told to switch it off. */
export async function deleteMaster(tx: Tx, key: MasterKey, id: string, reason: string, user: User) {
  const def = MASTERS[key];
  const old: Doc | null = def ? await model(tx, def.model).findUnique({ where: { id } }) : null;
  if (!old || !can(user, def.view)) throw new AppError("NOT_FOUND");
  if (!def.create) throw new AppError("IN_USE");
  if (!can(user, "master.edit")) return requestChange(tx, { entityType: key, entityId: id, label: recordLabel(old), kind: "DELETE", before: old, reason }, user);
  await removeMaster(tx, key, id, actor(user));
  return { requested: false as const };
}

async function removeMaster(tx: Tx, key: MasterKey, id: string, by: Actor) {
  const table = model(tx, MASTERS[key].model);
  const old: Doc | null = await table.findUnique({ where: { id } });
  if (!old) throw new AppError("NOT_FOUND");
  if (key === "account" && old.isSystem) throw new AppError("SYSTEM_ACCOUNT", { code: old.code });
  await table.delete({ where: { id } });
  await tx.attachment.updateMany({ where: { entityType: key, entityId: id }, data: { entityType: "deleted" } });
  await audit(tx, by, { action: "DELETE", entityType: key, entityId: id, label: recordLabel(old), before: old });
}

/** Staff ask for an approved document to be undone; the administrator does it directly. */
export async function requestReversal(tx: Tx, type: DocKey, id: string, kind: "REVERSE" | "CANCEL", reason: string, user: User) {
  const doc = await model(tx, DOCS[type].model).findUnique({ where: { id } });
  if (!doc || !can(user, DOCS[type].view)) throw new AppError("NOT_FOUND");
  const allowed = kind === "REVERSE" ? DOCS[type].reversible && doc.status === "APPROVED" : ["APPROVED", "PARTIALLY_ISSUED"].includes(doc.status) && ["PURCHASE_REQUEST", "PURCHASE_ORDER", "STOCK_RESERVATION"].includes(type);
  if (!allowed) throw new AppError("NOT_REVERSIBLE");
  return requestChange(tx, { entityType: type, entityId: id, label: doc.docNo, kind, reason }, user);
}

/** Runs when the administrator approves an edit request. Until then the record is untouched. */
export async function applyEditRequest(c: Ctx, r: Doc) {
  const by: User = { id: c.actor.id, name: c.actor.name, username: "", role: "ADMIN", permissions: [], ip: c.actor.ip };
  if (r.requestKind === "REVERSE") return reverseDocument(c.tx, r.entityType as DocKey, r.entityId, r.reason, by);
  if (r.requestKind === "CANCEL") return cancelDocument(c.tx, r.entityType as DocKey, r.entityId, r.reason, by);
  const key = r.entityType as MasterKey;
  if (r.requestKind === "DELETE") return removeMaster(c.tx, key, r.entityId, c.actor);
  const proposed = r.proposedData as Doc;
  const fields = MASTERS[key].fields;
  // Dates come back from the request as text.
  const values = Object.fromEntries(Object.entries(proposed).map(([k, v]) => [k, v && fields.find((f) => f.name === k)?.type === "date" ? toDate(String(v)) : v]));
  await updateMaster(c.tx, key, r.entityId, values, c.actor);
}

export type { DocStatus };
