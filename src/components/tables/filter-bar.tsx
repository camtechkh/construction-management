"use client";

import { Search, SlidersHorizontal, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { DateInput } from "@/components/forms/date-input";
import { LookupInput } from "@/components/forms/lookup-input";
import { useT } from "@/components/shared/i18n";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Filter } from "@/types/list";

/** Search, choices and dates above a table. The address holds them, so a filtered list can be bookmarked, printed and exported. */
export function FilterBar({ filters, hasDate, hasSearch }: { filters: Filter[]; hasDate: boolean; hasSearch: boolean }) {
  const t = useT();
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [open, setOpen] = useState(false);
  const [busy, start] = useTransition();
  const typed = useRef(false);

  const set = (values: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(values)) if (v) next.set(k, v); else next.delete(k);
    next.delete("page");
    start(() => router.replace(`${path}?${next}`, { scroll: false }));
  };
  const apply = useRef(set);
  useEffect(() => {
    apply.current = set;
  });
  useEffect(() => {
    if (!typed.current) return;
    const timer = setTimeout(() => apply.current({ q }), 350);
    return () => clearTimeout(timer);
  }, [q]);

  const names = [...filters.map((f) => f.name), ...(hasDate ? ["from", "to"] : [])];
  const active = names.filter((n) => params.get(n)).length;
  return (
    <div className="mb-3 space-y-3 print:hidden" aria-busy={busy}>
      <div className="flex gap-2">
        {hasSearch && (
          <label className="relative min-w-0 flex-1 sm:max-w-sm">
            <span className="sr-only">{t("search")}</span>
            <Search className="pointer-events-none absolute top-3 left-3 size-4 text-muted-foreground" aria-hidden />
            <input type="search" className="field pl-9" placeholder={t("search")} value={q} onChange={(e) => { typed.current = true; setQ(e.target.value); }} />
          </label>
        )}
        {names.length > 0 && <Button type="button" variant="outline" className="h-10 lg:hidden" aria-expanded={open} onClick={() => setOpen(!open)}><SlidersHorizontal /> {t("filters")}{active > 0 && ` (${active})`}</Button>}
        {(active > 0 || q) && <Button type="button" variant="ghost" className="h-10" onClick={() => { typed.current = false; setQ(""); set(Object.fromEntries([...names, "q"].map((n) => [n, ""]))); }}><X /> <span className="max-sm:sr-only">{t("clearFilters")}</span></Button>}
      </div>
      {names.length > 0 && (
        <div className={cn("grid gap-3 sm:grid-cols-3 lg:flex lg:flex-wrap", !open && "hidden lg:flex")}>
          {filters.map((f) => (
            <div key={f.name} className="min-w-0 lg:w-52">
              <span className="mb-0.5 block text-xs text-muted-foreground">{f.label}</span>
              {f.lookup ? (
                <LookupInput lookup={f.lookup} label={f.label} value={params.get(f.name) ?? ""} onChange={(v) => v !== (params.get(f.name) ?? "") && set({ [f.name]: v })} compact />
              ) : (
                <select className="field" aria-label={f.label} value={params.get(f.name) ?? ""} onChange={(e) => set({ [f.name]: e.target.value })}>
                  <option value="">{t("all")}</option>
                  {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              )}
            </div>
          ))}
          {hasDate && (["from", "to"] as const).map((k) => (
            <div key={k} className="lg:w-44"><span className="mb-0.5 block text-xs text-muted-foreground">{t(`f.${k}`)}</span><DateInput label={t(`f.${k}`)} value={params.get(k) ?? ""} onChange={(v) => set({ [k]: v })} /></div>
          ))}
        </div>
      )}
    </div>
  );
}
