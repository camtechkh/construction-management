import type { Tx } from "@/lib/prisma";
import { plain } from "@/lib/utils";

export type Actor = { id: string; name: string; role: "ADMIN" | "STAFF"; ip?: string | null };

type Entry = { action: string; entityType: string; entityId?: string | null; label?: string | null; before?: unknown; after?: unknown };

/** Only what changed is kept, so the log stays readable. */
export function changes(before: Record<string, unknown>, after: Record<string, unknown>) {
  const a = plain(before) as Record<string, unknown>;
  const b = plain(after) as Record<string, unknown>;
  const norm = (v: unknown) => (v === null || v === undefined ? "" : typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v) ? String(Number(v)) : JSON.stringify(v));
  const keys = Object.keys(b).filter((k) => norm(a[k]) !== norm(b[k]));
  return { keys, before: Object.fromEntries(keys.map((k) => [k, a[k] ?? null])), after: Object.fromEntries(keys.map((k) => [k, b[k] ?? null])) };
}

export async function audit(tx: Tx, actor: Actor | null, e: Entry) {
  const json = (v: unknown) => (v === undefined || v === null ? undefined : (plain(v) as object));
  await tx.auditLog.create({
    data: { userId: actor?.id, action: e.action, entityType: e.entityType, entityId: e.entityId, entityLabel: e.label, oldData: json(e.before), newData: json(e.after), ipAddress: actor?.ip },
  });
}
