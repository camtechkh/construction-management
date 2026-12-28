"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/** Pages inside a menu entry. The longest address that fits is the one we are on. */
export function SectionTabs({ groups }: { groups: { base: string; tabs: { href: string; label: string }[] }[] }) {
  const path = usePathname();
  const here = useRef<HTMLAnchorElement>(null);
  const tabs = groups.find((g) => path === g.base || path.startsWith(`${g.base}/`))?.tabs ?? [];
  const current = tabs.filter((t) => path === t.href || path.startsWith(`${t.href}/`)).sort((a, b) => b.href.length - a.href.length)[0];
  // Newer browsers return a promise here, which React would take for a cleanup function.
  useEffect(() => {
    void here.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [current?.href]);
  if (tabs.length < 2) return null;
  return (
    <div className="-mx-4 mb-4 overflow-x-auto border-b px-4 sm:mx-0 sm:px-0 print:hidden">
      <nav className="flex w-max gap-1">
        {tabs.map((t) => (
          <Link key={t.href} href={t.href} ref={t === current ? here : undefined} aria-current={t === current ? "page" : undefined} className={cn("border-b-2 border-transparent px-3 py-2 whitespace-nowrap text-muted-foreground hover:text-foreground", t === current && "border-primary font-medium text-primary")}>
            {t.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
