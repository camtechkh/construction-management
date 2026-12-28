/** Every permission, checked on the server by requireUser(). The interface only hides what is not allowed. */
export const PERMISSIONS = [
  "dashboard.view",
  "inventory.view",
  "cost.view",
  "master.create",
  "stock_in.create",
  "stock_out.create",
  "return.create",
  "reservation.create",
  "adjustment.create",
  "opening.create",
  "purchase.view",
  "purchase.create",
  "project.view",
  "maintenance.create",
  "sale.create",
  "expense.create",
  "payment.create",
  "import.use",
  "attachment.upload",
  "edit_request.create",
  "reports.view",
  // Admin only: these can never be granted to staff.
  "reports.finance",
  "accounting.view",
  "accounting.manage",
  "approval.decide",
  "master.edit",
  "user.manage",
  "audit.view",
  "settings.manage",
  "backup.manage",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

export const ADMIN_ONLY: readonly Permission[] = ["reports.finance", "accounting.view", "accounting.manage", "approval.decide", "master.edit", "user.manage", "audit.view", "settings.manage", "backup.manage"];

export const STAFF_DEFAULT: readonly Permission[] = PERMISSIONS.filter((p) => !ADMIN_ONLY.includes(p) && p !== "cost.view" && p !== "payment.create");

export type SessionUser = { id: string; name: string; username: string; role: "ADMIN" | "STAFF"; permissions: Permission[] };

export const can = (user: Pick<SessionUser, "role" | "permissions">, permission: Permission) =>
  user.role === "ADMIN" || (user.permissions.includes(permission) && !ADMIN_ONLY.includes(permission));
