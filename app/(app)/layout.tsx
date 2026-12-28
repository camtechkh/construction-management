import { getT } from "@/lib/i18n";
import { LogOut } from "lucide-react";
import { Suspense } from "react";
import { Flash } from "@/components/flash";
import { Nav, type NavGroup } from "@/components/nav";
import { logout } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { getBusiness } from "@/lib/business";
import { ROLE } from "@/lib/format";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const t = await getT();
  const [user, business] = await Promise.all([requireUser(), getBusiness()]);
  const admin = user.role === "admin";
  const groups: NavGroup[] = [
    { items: [{ href: "/", label: t("ទិដ្ឋភាពទូទៅ") }, { href: "/requests", label: t("សំណើសុំកែ"), count: user.pending }] },
    {
      title: t("ការលក់ និងប្រាក់"),
      items: [
        { href: "/invoices/new", label: t("លក់ទំនិញ") },
        { href: "/invoices", label: t("វិក្កយបត្រ") },
        { href: "/customers", label: t("អតិថិជន") },
        { href: "/cash", label: t("ចំណូល ចំណាយ") },
      ],
    },
    {
      title: t("ស្តុកសម្ភារៈ"),
      items: [
        { href: "/materials", label: t("បញ្ជីសម្ភារៈ") },
        { href: "/stock/in", label: t("ទទួលចូល") },
        { href: "/stock/out", label: t("បើកចេញ") },
        { href: "/movements", label: t("ប្រវត្តិចេញចូល") },
      ],
    },
    {
      title: t("គ្រឿងម៉ូទ័រ"),
      items: [
        { href: "/tools", label: t("បញ្ជីគ្រឿងម៉ូទ័រ") },
        { href: "/checkout", label: t("បើកចេញប្រើ") },
        { href: "/loans", label: t("ប្រគល់វិញ និងប្រវត្តិ") },
      ],
    },
    {
      title: t("ផ្សេងៗ"),
      items: [
        { href: "/closing", label: t("របាយការណ៍ និងបិទបញ្ជី") },
        { href: "/projects", label: t("ការដ្ឋាន") },
        ...(admin
          ? ([
              { href: "/users", label: t("អ្នកប្រើប្រាស់") },
              { href: "/audit", label: t("តាមដានសកម្មភាព") },
            ] as const)
          : []),
        { href: "/settings", label: t("ការកំណត់") },
      ],
    },
  ];
  return (
    <>
      <Nav groups={groups} business={business}>
        <p className="font-medium">{user.name}</p>
        <p className="text-sm text-white/70">{t(ROLE[user.role])}</p>
        <form action={logout}>
          <button className="mt-2 flex min-h-11 items-center gap-2 underline-offset-4 hover:underline">
            <LogOut aria-hidden className="size-5" /> {t("ចាកចេញ")}</button>
        </form>
      </Nav>
      <main className="p-4 sm:p-6 lg:ml-(--nav)">
        <div className="mx-auto max-w-7xl">
          <Suspense>
            <Flash />
          </Suspense>
          {children}
        </div>
      </main>
    </>
  );
}
