import { Suspense } from "react";
import { Flash } from "@/components/flash";
import { Nav } from "@/components/nav";
import { logout } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { getBusiness } from "@/lib/business";
import { ROLE } from "@/lib/format";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [user, business] = await Promise.all([requireUser(), getBusiness()]);
  const admin = user.role === "admin";
  const groups = [
    { items: [{ href: "/", label: "ទិដ្ឋភាពទូទៅ" }, { href: "/requests", label: "សំណើសុំកែ", count: user.pending }] },
    {
      title: "ស្តុកសម្ភារៈ",
      items: [
        { href: "/materials", label: "បញ្ជីសម្ភារៈ" },
        { href: "/stock/in", label: "ទទួលចូល" },
        { href: "/stock/out", label: "បើកចេញ" },
        { href: "/movements", label: "ប្រវត្តិចេញចូល" },
      ],
    },
    {
      title: "គ្រឿងម៉ូទ័រ",
      items: [
        { href: "/tools", label: "បញ្ជីគ្រឿងម៉ូទ័រ" },
        { href: "/checkout", label: "បើកចេញប្រើ" },
        { href: "/loans", label: "ប្រគល់វិញ និងប្រវត្តិ" },
      ],
    },
    {
      title: "ផ្សេងៗ",
      items: [
        { href: "/closing", label: "បិទបញ្ជី" },
        { href: "/projects", label: "ការដ្ឋាន" },
        ...(admin
          ? [
              { href: "/business", label: "អាជីវកម្ម និង Logo" },
              { href: "/users", label: "អ្នកប្រើប្រាស់" },
              { href: "/audit", label: "កំណត់ហេតុសកម្មភាព" },
            ]
          : []),
        { href: "/account", label: "គណនីរបស់ខ្ញុំ" },
      ],
    },
  ];
  return (
    <>
      <Nav groups={groups} business={business}>
        <p className="font-medium">{user.name}</p>
        <p className="text-sm text-white/70">{ROLE[user.role]}</p>
        <form action={logout}>
          <button className="mt-2 min-h-11 underline underline-offset-4">ចាកចេញ</button>
        </form>
      </Nav>
      <main className="p-4 sm:p-6 lg:ml-(--nav)">
        <div className="mx-auto max-w-6xl">
          <Suspense>
            <Flash />
          </Suspense>
          {children}
        </div>
      </main>
    </>
  );
}
