import Link from "next/link";
import { ReadAll } from "@/components/settings/forms";
import { PageHeader } from "@/components/shared/page-header";
import { requirePage } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { prisma } from "@/lib/prisma";
import { formatDateTime } from "@/lib/utils";
import type { Params } from "@/lib/errors";

export default async function Page() {
  const user = await requirePage();
  const [t, list] = await Promise.all([getT(), prisma.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 100 })]);
  return (
    <div className="max-w-4xl">
      <PageHeader title={t("nav.notifications")}>{list.some((n) => !n.readAt) && <ReadAll />}</PageHeader>
      <ul className="rounded-lg border bg-card">
        {list.map((n) => (
          <li key={n.id} className="border-b last:border-0">
            <Link href={`/notifications/${n.id}`} prefetch={false} className="flex gap-3 px-4 py-3 hover:bg-accent/60">
              <span aria-label={n.readAt ? undefined : t("unread")} className={`mt-2 size-2.5 shrink-0 rounded-full ${n.readAt ? "" : "bg-primary"}`} />
              <span className={n.readAt ? "text-muted-foreground" : "font-medium"}>{t(n.title, (n.params ?? {}) as Params)}<span className="block text-xs font-normal text-muted-foreground">{formatDateTime(n.createdAt)}</span></span>
            </Link>
          </li>
        ))}
        {!list.length && <li className="py-10 text-center text-muted-foreground">{t("noNotifications")}</li>}
      </ul>
    </div>
  );
}
