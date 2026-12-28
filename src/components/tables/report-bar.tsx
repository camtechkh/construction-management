"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { DateInput } from "@/components/forms/date-input";
import { LookupInput } from "@/components/forms/lookup-input";
import { useT } from "@/components/shared/i18n";
import { addDays, cn } from "@/lib/utils";
import type { LookupKey } from "@/types/defs";

/** Day, week, month, year or any range, and what the report can be narrowed to. */
export function ReportBar({ range, from, to, today, lookups }: { range: boolean; from: string; to: string; today: string; lookups: { name: string; label: string; lookup: LookupKey }[] }) {
  const t = useT();
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [busy, start] = useTransition();
  const set = (values: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(values)) if (v) next.set(k, v); else next.delete(k);
    start(() => router.replace(`${path}?${next}`, { scroll: false }));
  };
  const weekday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
  const month = `${today.slice(0, 7)}-01`;
  const lastEnd = addDays(month, -1);
  const quick: [string, string, string][] = [["today", today, today], ["thisWeek", addDays(today, -weekday), today], ["thisMonth", month, today], ["lastMonth", `${lastEnd.slice(0, 7)}-01`, lastEnd], ["thisYear", `${today.slice(0, 4)}-01-01`, today]];
  return (
    <div aria-busy={busy} className={cn("mb-3 flex flex-wrap items-end gap-3 print:hidden", busy && "opacity-60")}>
      {range && (
        <div role="group" aria-label={t("f.period")} className="flex flex-wrap gap-1">
          {quick.map(([k, a, b]) => <button key={k} type="button" aria-pressed={a === from && b === to} onClick={() => set({ from: a, to: b })} className={cn("h-10 rounded-md border px-3", a === from && b === to ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-accent")}>{t(k)}</button>)}
        </div>
      )}
      {range && <div className="w-44"><span className="mb-0.5 block text-xs text-muted-foreground">{t("f.from")}</span><DateInput label={t("f.from")} value={from} max={to} onChange={(v) => set({ from: v, to })} /></div>}
      <div className="w-44"><span className="mb-0.5 block text-xs text-muted-foreground">{t(range ? "f.to" : "f.asOf")}</span><DateInput label={t(range ? "f.to" : "f.asOf")} value={to} onChange={(v) => set(range ? { from: v && v < from ? v : from, to: v } : { to: v })} /></div>
      {lookups.map((l) => <div key={l.name} className="w-60"><span className="mb-0.5 block text-xs text-muted-foreground">{l.label}</span><LookupInput compact lookup={l.lookup} label={l.label} value={params.get(l.name) ?? ""} onChange={(v) => v !== (params.get(l.name) ?? "") && set({ [l.name]: v })} /></div>)}
    </div>
  );
}
