"use client";

import { useId } from "react";
import { useT } from "@/components/shared/i18n";
import { cn } from "@/lib/utils";
import type { Option } from "@/modules/lookups";
import type { FieldDef } from "@/types/defs";
import { DateInput } from "./date-input";
import { LookupInput } from "./lookup-input";

export type FormValues = Record<string, string | boolean>;
type Props = { field: FieldDef; value: string | boolean; onChange: (v: string | boolean, option?: Option | null) => void; error?: string; accessories?: string[]; extra?: string; canAdd?: boolean };

export const startValues = (fields: FieldDef[], from: Record<string, unknown> = {}): FormValues =>
  Object.fromEntries(fields.map((f) => {
    const v = from[f.name];
    if (f.type === "checkbox") return [f.name, v === true || (v === undefined && f.default === true)];
    // 5.0000 from the database is easier to read as 5.
    if (v !== undefined && v !== null) return [f.name, f.type === "number" && v !== "" ? String(Number(v)) : String(v)];
    return [f.name, typeof f.default === "string" ? f.default : ""];
  }));

export function Field({ field: f, value, onChange, error, accessories, extra, canAdd }: Props) {
  const t = useT();
  const id = useId();
  const label = t(f.label ?? `f.${f.name}`);
  const text = String(value ?? "");
  const common = { id, "aria-invalid": !!error || undefined, "aria-describedby": error || f.hint || extra ? `${id}-note` : undefined, "data-field": f.name };
  if (f.type === "checkbox")
    return (
      <label className="flex min-h-10 items-center gap-2 self-end">
        <input {...common} type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} className="size-5 accent-primary" /> {label}
      </label>
    );
  if (f.type === "accessories") {
    if (!accessories?.length) return null;
    const missing = text.split(",").map((x) => x.trim()).filter(Boolean);
    return (
      <fieldset className="sm:col-span-2">
        <legend className="mb-1 font-medium">{label}</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {accessories.map((a) => (
            <label key={a} className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-destructive" checked={missing.includes(a)} onChange={(e) => onChange((e.target.checked ? [...missing, a] : missing.filter((x) => x !== a)).join(", "))} /> {a}</label>
          ))}
        </div>
      </fieldset>
    );
  }
  return (
    <div className={cn("min-w-0", f.wide && "sm:col-span-2 lg:col-span-3", f.width === "wide" && "sm:col-span-2")}>
      <label htmlFor={id} className="mb-1 block font-medium">{label}{f.required && <span className="text-destructive" aria-hidden> *</span>}</label>
      {f.type === "textarea" ? (
        <textarea {...common} className="field" rows={3} value={text} onChange={(e) => onChange(e.target.value)} />
      ) : f.type === "select" ? (
        <select {...common} className="field" value={text} onChange={(e) => onChange(e.target.value)}>
          {(!f.required || !text) && f.default === undefined && <option value="">{f.required ? t("choose") : "-"}</option>}
          {f.options!.values.map((v) => <option key={v} value={v}>{t(`${f.options!.prefix}.${v}`)}</option>)}
        </select>
      ) : f.type === "date" ? (
        <DateInput id={id} value={text} onChange={onChange} invalid={!!error} />
      ) : f.type === "lookup" ? (
        <LookupInput id={id} lookup={f.lookup!} value={text} onChange={(v, o) => onChange(v, o)} label={label} invalid={!!error} canAdd={canAdd} />
      ) : (
        <input {...common} className={cn("field", (f.type === "number" || f.type === "integer") && "text-right tabular-nums")} inputMode={f.type === "number" ? "decimal" : f.type === "integer" ? "numeric" : undefined} autoComplete="off" value={text} onChange={(e) => onChange(e.target.value)} onFocus={(e) => (f.type === "number" || f.type === "integer") && e.currentTarget.select()} />
      )}
      {(error || f.hint || extra) && <p id={`${id}-note`} className={cn("mt-1 text-xs", error ? "text-destructive" : "text-muted-foreground")}>{error || extra || t(f.hint!)}</p>}
    </div>
  );
}
