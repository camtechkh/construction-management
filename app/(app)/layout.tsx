import { Suspense } from "react";
import { Flash } from "@/components/flash";
import { Nav } from "@/components/nav";
import { logout } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { ROLE } from "@/lib/format";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const admin = user.role === "admin";
  const [{ n }] = await query(
    "SELECT count(*) AS n FROM change_requests WHERE status = 'pending' AND ($1 OR requested_by = $2)",
    [admin, user.id],
  );
  const groups = [
    { items: [{ href: "/", label: "ទិដ្ឋភាពទូទៅ" }, { href: "/requests", label: "សំណើសុំកែ", count: n }] },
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
        { href: "/projects", label: "ការដ្ឋាន" },
        ...(admin
          ? [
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
      <Nav groups={groups}>
        <p className="font-medium">{user.name}</p>
        <p className="text-sm text-white/70">{ROLE[user.role]}</p>
        <form action={logout}>
          <button className="mt-2 min-h-11 underline underline-offset-4">ចាកចេញ</button>
        </form>
      </Nav>
      <main className="p-4 sm:p-6 lg:ml-64">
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
