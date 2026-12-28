"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { clientIp, requireUser, signIn, signOut } from "@/lib/auth";
import { AppError, toActionError, type ActionResult } from "@/lib/errors";
import { hashPassword, verifyPassword } from "@/lib/password";
import { ADMIN_ONLY, can, PERMISSIONS, type Permission } from "@/lib/permissions";
import { prisma, transaction, type Tx } from "@/lib/prisma";
import { DEFAULT_SETTINGS, setSettings, type Settings } from "@/lib/settings";
import { isIsoDate, today, toDate } from "@/lib/utils";
import { isUuid, MIN_PASSWORD, parse, userSchema } from "@/lib/validations";
import { DOCS } from "@/modules/documents";
import { prefill, type Prefill } from "@/modules/prefill";
import { closePeriod, openPeriod, pendingIn, reopenPeriod, runDepreciation } from "@/services/accounting.service";
import { cancelDocument, decide, reverseDocument, saveDocument, submitDocument, type User } from "@/services/approval.service";
import { audit } from "@/services/audit.service";
import { backupNow, readBackup, restore, type RestoreReport } from "@/services/backup.service";
import { deleteMaster, requestReversal, saveMaster, type MasterInput } from "@/services/edit-request.service";
import { confirmImport } from "@/services/import.service";
import { NOTIFICATION_TYPES } from "@/services/notification.service";
import { insertSample, removeSample } from "@/services/sample.service";
import type { DocKey } from "@/types/defs";
import { firstAdmin, setup } from "../../prisma/setup";

// Every action checks who is calling and what they may do before anything else.
async function act<T extends object>(permission: Permission | null, fn: (user: User) => Promise<T | void>): Promise<ActionResult<T>> {
  try {
    const user: User = { ...(await requireUser(permission ?? undefined)), ip: await clientIp() };
    const out = await fn(user);
    revalidatePath("/", "layout");
    return { ok: true, ...(out ?? {}) } as ActionResult<T>;
  } catch (e) {
    return toActionError(e);
  }
}
const uuid = (v: unknown) => {
  if (!isUuid(v)) throw new AppError("NOT_FOUND");
  return v;
};
const docKey = (v: unknown) => {
  if (typeof v !== "string" || !Object.hasOwn(DOCS, v)) throw new AppError("NOT_FOUND");
  return v as DocKey;
};
const text = (v: unknown, max = 500) => (typeof v === "string" ? v.trim().slice(0, max) : "");

// ----- Signing in -----

export async function loginAction(username: string, password: string): Promise<ActionResult> {
  try {
    await signIn(text(username, 50), String(password).slice(0, 200));
    return { ok: true };
  } catch (e) {
    return toActionError(e);
  }
}

export async function logoutAction() {
  await signOut();
  redirect("/login");
}

/** Only while there is no user at all: makes the first administrator. */
export async function setupAction(input: { name: string; username: string; password: string }): Promise<ActionResult> {
  try {
    const v = parse(userSchema, { ...input, role: "ADMIN" });
    await transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(710003)::text`;
      if (await tx.user.count()) throw new AppError("SETUP_DONE");
      await setup(tx);
      await firstAdmin(tx, v.username, v.password);
      await tx.user.updateMany({ data: { name: v.name } });
    });
    await signIn(v.username, v.password);
    return { ok: true };
  } catch (e) {
    return toActionError(e);
  }
}

export async function setPreference(name: "lang" | "size", value: string) {
  const allowed = { lang: ["km", "en"], size: ["90", "100", "115", "130", "150"] }[name];
  if (!allowed?.includes(value)) return;
  (await cookies()).set(name, value, { path: "/", maxAge: 31_536_000, sameSite: "lax" });
  revalidatePath("/", "layout");
}

// ----- Documents -----

type DocInput = { type: DocKey; id?: string; header: object; items?: object[]; attachments?: string[]; mode: "draft" | "submit" | "approve"; reason?: string };

export async function saveDocumentAction(input: DocInput) {
  return act(null, (user) =>
    transaction(async (tx) => {
      const type = docKey(input.type);
      const doc = await saveDocument(tx, { type, id: input.id ? uuid(input.id) : undefined, header: input.header, items: input.items, attachments: (input.attachments ?? []).filter(isUuid).slice(0, 30) }, user);
      if (input.mode !== "draft") {
        const approval = await submitDocument(tx, type, doc.id, user);
        if (input.mode === "approve") await decide(tx, { approvalId: approval.id, approve: true, override: true, comment: text(input.reason) }, user);
      }
      return { id: doc.id, no: doc.docNo };
    }),
  );
}

export async function submitDocumentAction(type: DocKey, id: string) {
  return act(null, (user) => transaction(async (tx) => void (await submitDocument(tx, docKey(type), uuid(id), user))));
}

export async function decideAction(input: { approvalId: string; approve: boolean; comment?: string; override?: boolean; approvedQty?: Record<string, string> }) {
  return act("approval.decide", (user) =>
    transaction(async (tx) => {
      const qty = z.record(z.string(), z.string().regex(/^\d{1,13}(\.\d{1,3})?$/)).safeParse(input.approvedQty ?? {});
      if (!qty.success) throw new AppError("BAD_NUMBER", { field: "@f.approvedQty" });
      return decide(tx, { approvalId: uuid(input.approvalId), approve: input.approve === true, comment: text(input.comment), override: input.override === true, approvedQty: qty.data }, user);
    }),
  );
}

export async function cancelDocumentAction(type: DocKey, id: string, reason: string) {
  return act(null, (user) =>
    transaction(async (tx) => {
      const key = docKey(type);
      const doc = await (tx as never as Record<string, { findUnique(a: object): Promise<{ status: string } | null> }>)[DOCS[key].model].findUnique({ where: { id: uuid(id) } });
      // Staff cannot call off what is already approved; it goes to the administrator as a request.
      if (user.role !== "ADMIN" && doc && ["APPROVED", "PARTIALLY_ISSUED"].includes(doc.status)) return requestReversal(tx, key, id, "CANCEL", text(reason), user);
      await cancelDocument(tx, key, id, text(reason), user);
      return { requested: false as const };
    }),
  );
}

export async function reverseDocumentAction(type: DocKey, id: string, reason: string) {
  return act(null, (user) =>
    transaction(async (tx) => {
      if (!can(user, "approval.decide")) return requestReversal(tx, docKey(type), uuid(id), "REVERSE", text(reason), user);
      await reverseDocument(tx, docKey(type), uuid(id), text(reason), user);
      return { requested: false as const };
    }),
  );
}

export async function prefillAction(type: DocKey, field: string, id: string): Promise<Prefill> {
  await requireUser(DOCS[docKey(type)].create);
  return prefill(type, field, uuid(id));
}

// ----- Basic records -----

export async function saveMasterAction(input: MasterInput) {
  return act(null, (user) => transaction((tx) => saveMaster(tx, { ...input, id: input.id ? uuid(input.id) : undefined, parentId: input.parentId ? uuid(input.parentId) : undefined, reason: text(input.reason), attachments: (input.attachments ?? []).filter(isUuid).slice(0, 30) }, user)));
}

export async function deleteMasterAction(key: MasterInput["key"], id: string, reason: string) {
  return act(null, (user) => transaction((tx) => deleteMaster(tx, key, uuid(id), text(reason), user)));
}

export async function deleteAttachmentAction(id: string) {
  return act("attachment.upload", (user) =>
    transaction(async (tx) => {
      const a = await tx.attachment.findUnique({ where: { id: uuid(id) } });
      if (!a) throw new AppError("NOT_FOUND");
      // Staff may take back a file they just chose, but not remove one from a saved record.
      if (user.role !== "ADMIN" && (a.uploadedById !== user.id || a.entityId)) throw new AppError("FORBIDDEN");
      // The stored file stays: older backups still point to it.
      await tx.attachment.delete({ where: { id: a.id } });
      await audit(tx, user, { action: "DELETE", entityType: "attachment", entityId: a.id, label: a.fileName });
    }),
  );
}

export async function linkAttachmentsAction(ids: string[], entityType: string, entityId: string) {
  return act("attachment.upload", (user) => transaction(async (tx) => void (await tx.attachment.updateMany({ where: { id: { in: ids.filter(isUuid) }, uploadedById: user.id, entityId: null }, data: { entityType: text(entityType, 40), entityId: uuid(entityId) } }))));
}

// ----- Users -----

async function keepAnAdmin(tx: Tx) {
  if (!(await tx.user.count({ where: { status: "ACTIVE", role: { name: "ADMIN" } } }))) throw new AppError("LAST_ADMIN");
}

export async function saveUserAction(input: { id?: string; name: string; username: string; email?: string; phone?: string; role: string; password?: string; active?: boolean }) {
  return act("user.manage", (user) =>
    transaction(async (tx) => {
      const v = parse(userSchema, { ...input, password: input.password || (input.id ? "unchanged-password" : "") });
      const role = await tx.role.findUniqueOrThrow({ where: { name: v.role } });
      const same = await tx.user.findUnique({ where: { username: v.username } });
      if (same && same.id !== input.id) throw new AppError("USERNAME_USED", {}, "username");
      const data = { name: v.name, username: v.username, email: v.email, phone: v.phone, roleId: role.id, ...(input.password && { passwordHash: await hashPassword(v.password) }) };
      if (input.id) {
        const id = uuid(input.id);
        const old = await tx.user.findUniqueOrThrow({ where: { id }, include: { role: true } });
        const status = input.active === false ? ("INACTIVE" as const) : ("ACTIVE" as const);
        await tx.user.update({ where: { id }, data: { ...data, status, failedLogins: 0, lockedUntil: null } });
        await keepAnAdmin(tx);
        // A new password or a switched-off account ends every open session of that person.
        if ((input.password || status === "INACTIVE" || old.roleId !== role.id) && id !== user.id) await tx.userSession.deleteMany({ where: { userId: id } });
        await audit(tx, user, { action: "UPDATE", entityType: "user", entityId: id, label: v.username, before: { name: old.name, role: old.role.name, status: old.status }, after: { name: v.name, role: v.role, status, passwordChanged: !!input.password } });
      } else {
        const made = await tx.user.create({ data: { ...data, passwordHash: await hashPassword(v.password) } });
        await audit(tx, user, { action: "CREATE", entityType: "user", entityId: made.id, label: v.username, after: { name: v.name, role: v.role } });
      }
    }),
  );
}

export async function savePermissionsAction(keys: string[]) {
  return act("user.manage", (user) =>
    transaction(async (tx) => {
      const wanted = PERMISSIONS.filter((p) => keys.includes(p) && !ADMIN_ONLY.includes(p));
      const role = await tx.role.findUniqueOrThrow({ where: { name: "STAFF" }, include: { permissions: { include: { permission: true } } } });
      await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
      const rows = await tx.permission.findMany({ where: { permissionKey: { in: [...wanted] } } });
      await tx.rolePermission.createMany({ data: rows.map((p) => ({ roleId: role.id, permissionId: p.id })) });
      await audit(tx, user, { action: "UPDATE", entityType: "role", entityId: role.id, label: "STAFF", before: { permissions: role.permissions.map((p) => p.permission.permissionKey).sort() }, after: { permissions: [...wanted].sort() } });
    }),
  );
}

export async function changePasswordAction(oldPassword: string, newPassword: string) {
  return act(null, async (user) => {
    const row = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    if (!(await verifyPassword(String(oldPassword).slice(0, 200), row.passwordHash))) throw new AppError("WRONG_PASSWORD", {}, "oldPassword");
    if (String(newPassword).length < MIN_PASSWORD || newPassword.length > 200) throw new AppError("SHORT_PASSWORD", { min: MIN_PASSWORD }, "newPassword");
    const passwordHash = await hashPassword(newPassword);
    await transaction(async (tx) => {
      await tx.user.update({ where: { id: user.id }, data: { passwordHash } });
      await audit(tx, user, { action: "UPDATE", entityType: "user", entityId: user.id, label: user.username, after: { passwordChanged: true } });
    });
  });
}

// ----- Settings -----

const settingsSchema = z.object({
  companyNameKh: z.string().trim().min(1, "REQUIRED").max(150), companyNameEn: z.string().trim().min(1, "REQUIRED").max(150), companyAddress: z.string().trim().max(300), companyPhone: z.string().trim().max(80), companyEmail: z.string().trim().max(120), companyTaxNumber: z.string().trim().max(60),
  companyLogoId: z.union([z.literal(""), z.uuid()]), allowAdminOverride: z.boolean(), usefulLifeMonths: z.coerce.number().int().min(1).max(600), residualPercent: z.coerce.number().min(0).max(100), backupRetentionDays: z.coerce.number().int().min(7).max(3650),
}).partial();

export async function saveSettingsAction(input: Partial<Settings>) {
  return act("settings.manage", (user) =>
    transaction(async (tx) => {
      const v = parse(settingsSchema, input) as Partial<Settings>;
      const before = Object.fromEntries((await tx.systemSetting.findMany({ where: { settingKey: { in: Object.keys(v) } } })).map((r) => [r.settingKey, r.settingValue]));
      await setSettings(tx, v);
      if (v.companyLogoId) await tx.attachment.updateMany({ where: { id: v.companyLogoId, uploadedById: user.id }, data: { entityType: "company" } });
      await audit(tx, user, { action: "UPDATE", entityType: "settings", before: { ...Object.fromEntries(Object.keys(v).map((k) => [k, DEFAULT_SETTINGS[k as keyof Settings]])), ...before }, after: v });
    }),
  );
}

export async function notificationSettingAction(type: string, on: boolean) {
  return act(null, async (user) => {
    if (!NOTIFICATION_TYPES.includes(type as "SYSTEM")) throw new AppError("NOT_FOUND");
    await prisma.notificationSetting.upsert({ where: { userId_notificationType: { userId: user.id, notificationType: type } }, create: { userId: user.id, notificationType: type, isEnabled: on === true }, update: { isEnabled: on === true } });
  });
}

export async function readNotificationsAction(id?: string) {
  return act(null, async (user) => void (await prisma.notification.updateMany({ where: { userId: user.id, readAt: null, ...(id && { id: uuid(id) }) }, data: { readAt: new Date() } })));
}

// ----- Books -----

/** Opens the twelve months of a year, so they can be seen and closed. */
export async function openYearAction(year: number) {
  return act("accounting.manage", (user) =>
    transaction(async (tx) => {
      const y = Math.floor(Number(year));
      if (!(y >= 2015 && y <= Number(today().slice(0, 4)) + 1)) throw new AppError("BAD_VALUE", { field: "@f.year" });
      await openPeriod(tx, toDate(`${y}-12-31`));
      await audit(tx, user, { action: "CREATE", entityType: "fiscalYear", label: String(y) });
    }),
  );
}
export async function depreciationAction(periodId: string) {
  return act("accounting.manage", (user) => transaction((tx) => runDepreciation(tx, uuid(periodId), user)));
}
export async function closePeriodAction(periodId: string) {
  return act("accounting.manage", (user) => transaction((tx) => closePeriod(tx, uuid(periodId), user)));
}
export async function reopenPeriodAction(periodId: string, reason: string) {
  return act("accounting.manage", (user) => transaction((tx) => reopenPeriod(tx, uuid(periodId), text(reason), user)));
}

/** Closing by day, week or any range: nothing dated on or before the day can be added or changed. */
export async function lockBooksAction(date: string, reason: string) {
  return act("accounting.manage", (user) =>
    transaction(async (tx) => {
      if (date && (!isIsoDate(date) || date > today())) throw new AppError("BAD_DATE", { field: "@f.lockDate" }, "date");
      const old = (await tx.systemSetting.findUnique({ where: { settingKey: "booksLockedUntil" } }))?.settingValue ?? "";
      if ((!date || date < String(old)) && !text(reason)) throw new AppError("REASON_NEEDED", {}, "reason");
      if (date) {
        const waiting = await pendingIn(tx, undefined, toDate(date));
        if (waiting) throw new AppError("PENDING_IN_PERIOD", { count: waiting });
      }
      await setSettings(tx, { booksLockedUntil: date });
      await audit(tx, user, { action: date >= String(old) && date ? "CLOSE" : "REOPEN", entityType: "books", label: date || "-", before: { booksLockedUntil: old }, after: { booksLockedUntil: date, reason: text(reason) } });
    }),
  );
}

// ----- Import, backup, sample data -----

export async function confirmImportAction(id: string) {
  return act("import.use", (user) => confirmImport(uuid(id), user));
}
export async function backupAction() {
  return act("backup.manage", async (user) => void (await backupNow("MANUAL", user)));
}
export async function restoreAction(id: string, test: boolean, confirmation: string): Promise<ActionResult<{ report: RestoreReport }>> {
  return act("backup.manage", async (user) => {
    const { data } = await readBackup(uuid(id));
    if (!test) {
      if (confirmation !== "RESTORE") throw new AppError("TYPE_RESTORE", {}, "confirmation");
      await backupNow("BEFORE_RESTORE", user);
    }
    return { report: await restore(data, user, test) };
  });
}
export async function sampleAction(insert: boolean) {
  return act("settings.manage", (user) => (insert ? insertSample(user) : removeSample(user)));
}

