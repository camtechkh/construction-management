"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { useState } from "react";
import { Icon } from "@/components/shared/icons";
import { useT } from "@/components/shared/i18n";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

export type MenuItem = { base: string; href: string; label: string; icon: string; badge?: number };
type Props = { items: MenuItem[]; company: string; logo?: string };

function Brand({ company, logo }: Omit<Props, "items">) {
  return (
    <Link href="/dashboard" className="flex items-center gap-3 border-b px-4 py-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {logo ? <img src={`/api/files/${logo}`} alt="" className="size-10 rounded object-contain" /> : <span className="grid size-10 shrink-0 place-items-center rounded bg-primary text-primary-foreground"><Icon name="logo" className="size-6" /></span>}
      <span className="line-clamp-2 font-semibold">{company}</span>
    </Link>
  );
}

function Items({ items, done }: { items: MenuItem[]; done?: () => void }) {
  const t = useT();
  const path = usePathname();
  return (
    <nav aria-label={t("menu")} className="flex-1 overflow-y-auto p-2">
      <ul className="space-y-0.5">
        {items.map((i) => {
          const here = path === i.base || path.startsWith(`${i.base}/`);
          return (
            <li key={i.base}>
              <Link href={i.href} onClick={done} aria-current={here ? "page" : undefined} className={cn("flex min-h-10 items-center gap-3 rounded-md px-3 py-1.5 hover:bg-accent", here && "bg-primary font-medium text-primary-foreground hover:bg-primary")}>
                <Icon name={i.icon} className="size-5 shrink-0" />
                <span className="flex-1">{i.label}</span>
                {!!i.badge && <span className={cn("rounded-full px-2 text-xs font-semibold", here ? "bg-white text-primary" : "bg-destructive text-white")}>{i.badge}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function Sidebar(p: Props) {
  return (
    <aside className="sticky top-0 hidden h-dvh w-(--sidebar) shrink-0 flex-col border-r bg-card lg:flex print:hidden">
      <Brand {...p} />
      <Items items={p.items} />
    </aside>
  );
}

export function MobileMenu(p: Props) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild><Button variant="outline" size="icon" className="lg:hidden" aria-label={t("menu")}><Menu className="size-5" /></Button></SheetTrigger>
      <SheetContent side="left" className="w-[min(20rem,88vw)] gap-0 p-0" aria-describedby={undefined}>
        <SheetTitle className="sr-only">{t("menu")}</SheetTitle>
        <Brand {...p} />
        <Items items={p.items} done={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}
