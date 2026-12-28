import type { Tx } from "@/lib/prisma";
import type { Params } from "@/lib/errors";
import { today, toDate } from "@/lib/utils";
import { prisma, transaction } from "@/lib/prisma";
import { expireReservations } from "./inventory.service";

export const NOTIFICATION_TYPES = ["APPROVAL", "DECISION", "LOW_STOCK", "OVERDUE", "INVOICE_DUE", "SYSTEM"] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

type Note = { type: NotificationType; title: string; params?: Params; link?: string; referenceType?: string; referenceId?: string };

export async function notify(tx: Tx, userIds: string[], n: Note) {
  if (!userIds.length) return;
  const off = await tx.notificationSetting.findMany({ where: { userId: { in: userIds }, notificationType: n.type, isEnabled: false } });
  const to = [...new Set(userIds)].filter((id) => !off.some((o) => o.userId === id));
  if (to.length)
    await tx.notification.createMany({ data: to.map((userId) => ({ userId, title: n.title, params: n.params ?? {}, notificationType: n.type, link: n.link, referenceType: n.referenceType, referenceId: n.referenceId })) });
}

export async function adminIds(tx: Tx) {
  return (await tx.user.findMany({ where: { status: "ACTIVE", role: { name: "ADMIN" } }, select: { id: true } })).map((u) => u.id);
}

export async function notifyAdmins(tx: Tx, n: Note, except?: string) {
  await notify(tx, (await adminIds(tx)).filter((id) => id !== except), n);
}

/**
 * Once a day (the first visit, or the nightly job): lets reservations expire and reports
 * tools not returned, invoices due and stock below its minimum.
 */
export async function dailyCheck() {
  const day = today();
  const key = "lastDailyCheck";
  const done = await prisma.systemSetting.findUnique({ where: { settingKey: key } });
  if (done?.settingValue === day) return false;
  return transaction(async (tx) => {
    // Whoever gets the row first does the work; anyone else finds the date already changed.
    await tx.systemSetting.upsert({ where: { settingKey: key }, create: { settingKey: key, settingValue: "" }, update: {} });
    const [row] = await tx.$queryRaw<{ setting_value: string }[]>`SELECT setting_value FROM system_settings WHERE setting_key = ${key} FOR UPDATE`;
    if (row.setting_value === day) return false;
    await tx.systemSetting.update({ where: { settingKey: key }, data: { settingValue: day } });

    await expireReservations(tx);
    const everyone = (await tx.user.findMany({ where: { status: "ACTIVE" }, select: { id: true } })).map((u) => u.id);
    const overdue = await tx.equipmentAssignment.count({ where: { status: "ACTIVE", expectedReturnDate: { lt: toDate(day) } } });
    if (overdue) await notify(tx, everyone, { type: "OVERDUE", title: "note.overdue", params: { count: overdue }, link: "/equipment/assignments?status=OVERDUE" });
    const due = await tx.supplierInvoice.count({ where: { status: { in: ["UNPAID", "PARTIAL"] }, dueDate: { lte: toDate(day) } } });
    if (due) await notifyAdmins(tx, { type: "INVOICE_DUE", title: "note.invoiceDue", params: { count: due }, link: "/purchases/invoices?status=OVERDUE" });
    const [{ low }] = await tx.$queryRaw<{ low: number }[]>`
      SELECT count(*)::int AS low FROM materials m LEFT JOIN material_balances b ON b.material_id = m.id
      WHERE m.status = 'ACTIVE' AND m.min_stock > 0 AND COALESCE(b.quantity_on_hand - b.reserved_quantity, 0) < m.min_stock`;
    if (low) await notify(tx, everyone, { type: "LOW_STOCK", title: "note.lowStock", params: { count: low }, link: "/materials?status=LOW" });
    return true;
  });
}
