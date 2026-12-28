import { PermissionMatrix, UserButton } from "@/components/settings/forms";
import { PageHeader } from "@/components/shared/page-header";
import { Status } from "@/components/shared/status";
import { requirePage } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { prisma } from "@/lib/prisma";
import { formatDateTime } from "@/lib/utils";

export default async function Page() {
  await requirePage("user.manage");
  const [t, users, staff] = await Promise.all([getT(), prisma.user.findMany({ include: { role: true }, orderBy: { name: "asc" } }), prisma.role.findUniqueOrThrow({ where: { name: "STAFF" }, include: { permissions: { include: { permission: true } } } })]);
  return (
    <>
      <PageHeader title={t("nav.users")}><UserButton /></PageHeader>
      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="grid-table">
          <thead><tr>{["name", "username", "role", "phone", "email", "lastLogin", "status"].map((k) => <th key={k}>{t(`f.${k}`)}</th>)}<th>{t("actions")}</th></tr></thead>
          <tbody>{users.map((u) => <tr key={u.id}><td>{u.name}</td><td>{u.username}</td><td>{t(`role.${u.role.name}`)}</td><td>{u.phone}</td><td>{u.email}</td><td className="whitespace-nowrap">{formatDateTime(u.lastLoginAt)}</td><td><Status value={u.status} label={t(`status.${u.status}`)} /></td><td><UserButton user={{ id: u.id, name: u.name, username: u.username, email: u.email, phone: u.phone, role: u.role.name, status: u.status }} /></td></tr>)}</tbody>
        </table>
      </div>
      <h2 className="mt-8 mb-1 text-base font-semibold">{t("permissions")}</h2>
      <p className="mb-3 text-muted-foreground">{t("hint.permissions")}</p>
      <PermissionMatrix granted={staff.permissions.map((p) => p.permission.permissionKey)} />
    </>
  );
}
