"use client";

import { Search, SlidersHorizontal, X } from "lucide-react";
import Form from "next/form";
import { useState } from "react";
import { DateInput } from "./date-input";
import { useT } from "./i18n";
import Link from "./link";

export type Filter =
  | { type: "text"; name: string; label: string; suggest?: string[] }
  | { type: "select"; name: string; label: string; options: [string, string][]; /** Label of the unfiltered choice. */ empty?: string }
  | { type: "date"; name: string; label: string }
  | { type: "check"; name: string; label: string };

/** Filters live in the address, so a filtered list can be shared, exported and reopened. */
export function FilterBar({ path, params, filters }: { path: string; params: Record<string, string>; filters: Filter[] }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const active = filters.filter((f) => params[f.name]).length;
  const more = `${open ? "flex" : "hidden"} sm:flex`;
  return (
    <Form
      key={JSON.stringify(params)}
      action={path}
      className="card mb-4 flex flex-wrap items-end gap-2 p-3!"
      // Choosing from a list or calendar applies at once; typed text waits for Enter or the button.
      onChange={(e) => {
        const el = e.target as Element as HTMLInputElement;
        if (el.type !== "text") e.currentTarget.requestSubmit();
      }}
    >
      {filters.map((f) =>
        f.type === "text" ? (
          <label key={f.name} className="min-w-0 flex-1 basis-full text-sm text-soft sm:max-w-72 sm:min-w-52 sm:basis-0">
            {f.label}
            <input type="text" name={f.name} defaultValue={params[f.name]} list={f.suggest && `${f.name}-suggest`} autoComplete="off" className="input text-ink" />
            {f.suggest && (
              <datalist id={`${f.name}-suggest`}>
                {f.suggest.map((s) => <option key={s} value={s} />)}
              </datalist>
            )}
          </label>
        ) : f.type === "select" ? (
          <label key={f.name} className={`${more} max-w-full flex-col text-sm text-soft`}>
            {f.label}
            <select name={f.name} defaultValue={params[f.name] ?? ""} className="input w-auto max-w-56 text-ink">
              <option value="">{f.empty ?? t("ទាំងអស់")}</option>
              {f.options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        ) : f.type === "date" ? (
          <label key={f.name} className={`${more} flex-col text-sm text-soft`}>
            {f.label}
            <DateInput name={f.name} defaultValue={params[f.name]} />
          </label>
        ) : (
          <label key={f.name} className={`${more} min-h-11 items-center gap-2 px-1`}>
            <input type="checkbox" name={f.name} value="1" defaultChecked={!!params[f.name]} className="size-5 accent-accent" /> {f.label}
          </label>
        ),
      )}
      <button className="btn"><Search aria-hidden /> {t("ស្វែងរក")}</button>
      {filters.length > 1 && (
        <button type="button" className="btn sm:hidden" aria-expanded={open} onClick={() => setOpen(!open)}>
          <SlidersHorizontal aria-hidden /> {t("តម្រង")}
        </button>
      )}
      {active > 0 && <Link className="btn" href={path}><X aria-hidden /> {t("សម្អាតតម្រង ({0})", active)}</Link>}
    </Form>
  );
}
