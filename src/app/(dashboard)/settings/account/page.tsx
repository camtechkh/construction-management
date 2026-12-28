import { NotificationToggles, PasswordForm } from "@/components/settings/forms";
import { PageHeader, Panel } from "@/components/shared/page-header";
import { requirePage } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { prisma } from "@/lib/prisma";
import { NOTIFICATION_TYPES } from "@/services/notification.service";

export default async function Page() {
  const user = await requirePage();
  const [t, off] = await Promise.all([getT(), prisma.notificationSetting.findMany({ where: { userId: user.id, isEnabled: false } })]);
  return (
    <div className="max-w-4xl space-y-4">
      <PageHeader title={t("tab.account")} note={`${user.name} · ${user.username} · ${t(`role.${user.role}`)}`} />
      <Panel title={t("changePassword")}><PasswordForm /></Panel>
      <Panel title={t("notificationSettings")}><NotificationToggles types={NOTIFICATION_TYPES.map((key) => ({ key, on: !off.some((o) => o.notificationType === key) }))} /></Panel>
    </div>
  );
}
