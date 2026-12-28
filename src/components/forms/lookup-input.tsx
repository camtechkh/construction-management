"use client";

import { Check, ChevronsUpDown, Plus, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useT } from "@/components/shared/i18n";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { Option } from "@/modules/lookups";
import type { LookupKey, MasterKey } from "@/types/defs";
import { MasterDialog } from "./master-dialog";

const fetchOptions = async (key: LookupKey, params: Record<string, string>): Promise<Option[]> => {
  const r = await fetch(`/api/lookup/${key}?${new URLSearchParams(params)}`);
  return r.ok ? r.json() : [];
};
/** Lists that can be added to without leaving the form. */
const ADD: Partial<Record<LookupKey, MasterKey>> = { material: "material", supplier: "supplier", customer: "customer", project: "project", materialCategory: "category", equipmentCategory: "category", unit: "unit", location: "location" };

type Props = { id?: string; lookup: LookupKey; value: string; onChange: (value: string, option: Option | null) => void; label: string; invalid?: boolean; compact?: boolean; canAdd?: boolean };

/** A box to search a list by code or name and pick one, for lists of any length. */
export function LookupInput({ id, lookup, value, onChange, label, invalid, compact, canAdd = true }: Props) {
  const t = useT();
  const list = useId();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [options, setOptions] = useState<Option[] | null>(null);
  const [chosen, setChosen] = useState<Option | null>(null);
  const [at, setAt] = useState(0);
  const [adding, setAdding] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const report = useRef(onChange);
  useEffect(() => {
    report.current = onChange;
  });

  // A value that came with the form, or from another document, still needs its name.
  useEffect(() => {
    if (!value || chosen?.value === value) return;
    let stale = false;
    fetchOptions(lookup, { id: value }).then(([o]) => {
      if (stale || !o) return;
      setChosen(o);
      report.current(value, o);
    });
    return () => {
      stale = true;
    };
  }, [value, lookup, chosen]);

  useEffect(() => {
    if (!open) return;
    let stale = false;
    const timer = setTimeout(() => fetchOptions(lookup, { q }).then((o) => !stale && (setOptions(o), setAt(0))), q ? 180 : 0);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [open, q, lookup]);

  const shown = chosen?.value === value ? chosen : null;
  const pick = (o: Option | null) => {
    setChosen(o);
    onChange(o?.value ?? "", o);
    setOpen(false);
    setQ("");
  };
  const add = ADD[lookup];
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <div className="relative">
          <input
            ref={input} id={id} role="combobox" aria-expanded={open} aria-controls={list} aria-label={label} aria-invalid={invalid} autoComplete="off" className="field pr-16"
            placeholder={compact ? t("all") : t("search")} value={open ? q : (shown?.label ?? "")}
            onFocus={(e) => e.currentTarget.select()} onClick={() => setOpen(true)}
            onChange={(e) => { setQ(e.target.value); setOpen(true); }}
            onKeyDown={(e) => {
              if (e.key === "Escape") return setOpen(false);
              if (e.key === "Tab") return setOpen(false);
              if (!["ArrowDown", "ArrowUp", "Enter"].includes(e.key)) return;
              if (e.key === "Enter" && !open) return;
              e.preventDefault();
              if (!open) return setOpen(true);
              if (e.key === "Enter") return options?.[at] && pick(options[at]);
              setAt((n) => Math.max(0, Math.min((options?.length ?? 1) - 1, n + (e.key === "ArrowDown" ? 1 : -1))));
            }}
          />
          <span className="absolute inset-y-0 right-1 flex items-center">
            {value && <button type="button" aria-label={t("clear")} className="grid size-8 place-items-center rounded text-muted-foreground hover:text-foreground" onClick={() => pick(null)}><X className="size-4" /></button>}
            <button type="button" tabIndex={-1} aria-hidden className="grid size-8 place-items-center text-muted-foreground" onClick={() => { input.current?.focus(); setOpen(!open); }}><ChevronsUpDown className="size-4" /></button>
          </span>
        </div>
      </PopoverAnchor>
      <PopoverContent align="start" className="w-[max(var(--radix-popover-trigger-width),16rem)] max-w-[92vw] p-1" onOpenAutoFocus={(e) => e.preventDefault()} onInteractOutside={(e) => input.current?.parentElement?.contains(e.target as Node) && e.preventDefault()}>
        <ul id={list} role="listbox" className="max-h-72 overflow-y-auto">
          {options === null && <li className="px-3 py-2 text-muted-foreground">{t("loading")}</li>}
          {options?.length === 0 && <li className="px-3 py-2 text-muted-foreground">{t("nothingFound")}</li>}
          {options?.map((o, i) => (
            <li key={o.value} role="option" aria-selected={o.value === value} onMouseEnter={() => setAt(i)} onClick={() => pick(o)} className={cn("flex cursor-pointer items-start gap-2 rounded px-3 py-1.5", i === at && "bg-accent")}>
              <Check className={cn("mt-1 size-4 shrink-0", o.value !== value && "invisible")} />
              <span className="min-w-0"><span className="block">{o.label}</span>{o.sub && <span className="block text-xs text-muted-foreground">{o.sub}</span>}</span>
            </li>
          ))}
        </ul>
        {add && canAdd && !compact && (
          <button type="button" className="mt-1 flex w-full items-center gap-2 rounded border-t px-3 py-2 font-medium text-primary hover:bg-accent" onClick={() => { setOpen(false); setAdding(true); }}>
            <Plus className="size-4" /> {t("addNew")}: {t(`master.${add}`)}
          </button>
        )}
      </PopoverContent>
      {add && adding && (
        <MasterDialog
          master={add} open onOpenChange={setAdding} initial={lookup === "equipmentCategory" ? { categoryType: "EQUIPMENT" } : undefined}
          onSaved={(newId) => newId && fetchOptions(lookup, { id: newId }).then(([o]) => o && pick(o))}
        />
      )}
    </Popover>
  );
}
