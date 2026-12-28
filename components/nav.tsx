"use client";

import { useT } from "@/components/i18n";
import {
  Activity,
  CalendarCheck,
  ClipboardCheck,
  Contact,
  Drill,
  HardHat,
  History,
  LayoutDashboard,
  Menu,
  Package,
  PackageMinus,
  PackagePlus,
  Receipt,
  Settings,
  ShoppingCart,
  Truck,
  Undo2,
  Users,
  Wallet,
  Warehouse,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import type { Business } from "@/lib/business";
import { FontSize, LangSwitch } from "./preferences";

const ICONS = {
  "/": LayoutDashboard,
  "/requests": ClipboardCheck,
  "/invoices/new": ShoppingCart,
  "/invoices": Receipt,
  "/customers": Contact,
  "/cash": Wallet,
  "/materials": Package,
  "/stock/in": PackagePlus,
  "/stock/out": PackageMinus,
  "/movements": History,
  "/tools": Drill,
  "/checkout": Truck,
  "/loans": Undo2,
  "/closing": CalendarCheck,
  "/projects": HardHat,
  "/users": Users,
  "/audit": Activity,
  "/settings": Settings,
};

type Item = { href: keyof typeof ICONS; label: string; count?: number };

export type NavGroup = { title?: string; items: Item[] };

type Props = { groups: NavGroup[]; business: Business; children: ReactNode };

export function Nav({ groups, business, children }: Props) {
  const t = useT();
  const path = usePathname();
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === path; // moving to another page closes the phone menu by itself
  const items = groups.flatMap((g) => g.items);
  const current = items
    .filter((i) => (i.href === "/" ? path === "/" : path === i.href || path.startsWith(`${i.href}/`)))
    .sort((a, b) => b.href.length - a.href.length)[0];
  const waiting = items.reduce((n, i) => n + (i.count ?? 0), 0);

  return (
    <div className="bg-frame text-white lg:fixed lg:inset-y-0 lg:w-(--nav) lg:overflow-y-auto print:hidden">
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="flex min-w-0 items-center gap-2 text-lg leading-7 font-semibold">
          {business.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={business.logo} alt="" className="size-10 shrink-0 rounded bg-white object-contain p-0.5" />
          ) : (
            <Warehouse aria-hidden className="size-8 shrink-0" />
          )}
          <span className="min-w-0 break-words">
            {business.name}
            {business.warehouse && <span className="block text-sm font-normal text-white/75">{business.warehouse}</span>}
          </span>
        </Link>
        <button
          type="button"
          className="flex min-h-11 shrink-0 items-center gap-2 rounded-md border border-white/40 px-3 lg:hidden"
          aria-expanded={open}
          onClick={() => setOpenAt(open ? null : path)}
        >
          {open ? <X aria-hidden className="size-5" /> : <Menu aria-hidden className="size-5" />}
          {open ? t("បិទ") : t("ម៉ឺនុយ")}
          {!open && waiting > 0 && <span className="rounded bg-accent px-1.5 text-sm">{waiting}</span>}
        </button>
      </div>
      <div className="flex gap-2 px-4 pb-3">
        <LangSwitch />
        <FontSize />
      </div>
      <div className={`${open ? "block" : "hidden"} px-2 pb-4 lg:block`}>
        {groups.map((g, i) => (
          <nav key={i} aria-label={g.title ?? t("ទូទៅ")} className="mb-2">
            {g.title && <p className="px-3 pt-2 text-sm text-white/65">{g.title}</p>}
            {g.items.map((item) => {
              const Icon = ICONS[item.href];
              return (
              <Link
                key={item.href}
                href={item.href}
                prefetch // the whole page, so that the click has nothing left to wait for
                aria-current={item === current ? "page" : undefined}
                className={`flex min-h-11 items-center gap-3 rounded-md lg:min-h-9 px-3 ${item === current ? "bg-white font-medium text-frame" : "hover:bg-white/10"}`}
              >
                <Icon aria-hidden className="size-5 shrink-0" />
                <span className="min-w-0 flex-1">{item.label}</span>
                {!!item.count && <span className="rounded bg-accent px-2 text-sm text-white">{item.count}</span>}
              </Link>
              );
            })}
          </nav>
        ))}
        <div className="border-t border-white/20 px-3 pt-3">{children}</div>
      </div>
    </div>
  );
}
