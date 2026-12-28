import Link from "next/link";
import { Bell } from "lucide-react";
import { cookies } from "next/headers";
import { after } from "next/server";
import type { ReactNode } from "react";
import { SectionTabs } from "@/components/layout/section-tabs";
import { MobileMenu, Sidebar, type MenuItem } from "@/components/layout/sidebar";
import { UserMenu } from "@/components/layout/user-menu";
import { Preferences } from "@/components/shared/preferences";
import { requirePage } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { can } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { NAV } from "@/modules/nav";
import { dailyCheck } from "@/services/notification.service";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const user = await requirePage();
  const [t, settings, unread, waiting, jar] = await Promise.all([
    getT(), getSettings(), prisma.notification.count({ where: { userId: user.id, readAt: null } }),
    prisma.approvalRequest.count({ where: { status: "PENDING", ...(!can(user, "approval.decide") && { submittedById: user.id }) } }), cookies(),
  ]);
  after(() => dailyCheck().catch(console.error));
  const sections = NAV.map((s) => ({ ...s, tabs: s.tabs?.filter((x) => can(user, x.permission)) })).filter((s) => can(user, s.permission) && (!s.tabs || s.tabs.length));
  const items: MenuItem[] = sections.map((s) => ({ base: s.href, href: s.tabs?.[0].href ?? s.href, label: t(s.label), icon: s.icon, badge: s.href === "/approvals" ? waiting : s.href === "/notifications" ? unread : undefined }));
  const groups = sections.flatMap((s) => (s.tabs ? [{ base: s.href, tabs: s.tabs.map((x) => ({ href: x.href, label: t(x.label) })) }] : []));
  const brand = { items, company: t.nameOf({ nameKh: settings.companyNameKh, nameEn: settings.companyNameEn }), logo: settings.companyLogoId || undefined };
  return (
    <div className="flex">
      <Sidebar {...brand} />
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-1 border-b bg-card px-3 sm:px-5 print:hidden">
          <MobileMenu {...brand} />
          <span className="ml-2 truncate font-semibold lg:hidden">{brand.company}</span>
          <span className="flex-1" />
          <Preferences size={jar.get("size")?.value ?? "100"} />
          <Link href="/notifications" aria-label={t("nav.notifications")} title={t("nav.notifications")} className="relative grid size-9 place-items-center rounded-md hover:bg-accent">
            <Bell className="size-5" aria-hidden />
            {unread > 0 && <span className="absolute -top-0.5 right-0 rounded-full bg-destructive px-1.5 text-[0.7rem] leading-4 font-semibold text-white">{unread > 99 ? "99+" : unread}</span>}
          </Link>
          <UserMenu name={user.name} role={user.role} />
        </header>
        {settings.sampleData && <p className="border-b border-[#e8c88f] bg-[#fdf3df] px-4 py-2 text-warn print:hidden">{t("sample.banner")} {can(user, "settings.manage") && <Link href="/settings" className="font-medium underline">{t("sample.remove")}</Link>}</p>}
        <main className="p-4 sm:p-5 print:p-0">
          <SectionTabs groups={groups} />
          {children}
        </main>
      </div>
    </div>
  );
}
