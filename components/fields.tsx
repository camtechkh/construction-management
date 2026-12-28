import { getT } from "@/lib/i18n";
import type { Field, Values } from "@/lib/fields";
import { query } from "@/lib/db";
import { CASH_CATEGORIES } from "@/lib/format";
import { DateInput } from "./date-input";
import { PhotoInput } from "./photo-input";

const SUGGEST = {
  material_categories: "SELECT DISTINCT category AS v FROM materials WHERE category IS NOT NULL AND NOT archived ORDER BY 1",
  tool_categories: "SELECT DISTINCT category AS v FROM tools WHERE category IS NOT NULL AND NOT archived ORDER BY 1",
  brands: "SELECT DISTINCT brand AS v FROM materials WHERE brand IS NOT NULL AND NOT archived ORDER BY 1",
  suppliers: "SELECT DISTINCT supplier AS v FROM materials WHERE supplier IS NOT NULL AND NOT archived ORDER BY 1",
  cash_categories: "SELECT DISTINCT category AS v FROM cash WHERE category IS NOT NULL AND NOT voided ORDER BY 1",
  units: "SELECT DISTINCT unit AS v FROM materials WHERE NOT archived ORDER BY 1",
};

/** Use prefix when a page has two forms, so that every field keeps its own id. */
export async function Fields({ fields, values = {}, prefix = "" }: { fields: Field[]; values?: Values; prefix?: string }) {
  const t = await getT();
  const projects = fields.some((f) => f.type === "project")
    ? await query("SELECT id, name FROM projects WHERE NOT archived OR id = $1 ORDER BY name", [values.project_id ?? 0])
    : [];
  const customers = fields.some((f) => f.type === "customer")
    ? await query("SELECT id, name, phone FROM customers WHERE NOT archived OR id = $1 ORDER BY name", [values.customer_id ?? 0])
    : [];
  const lists = await Promise.all(
    fields.map(async (f) => {
      if (!f.suggest) return null;
      const used = (await query(SUGGEST[f.suggest])).map((r) => r.v as string);
      return f.suggest === "cash_categories" ? [...new Set([...CASH_CATEGORIES.map((v) => t(v)), ...used])] : used;
    }),
  );
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {fields.map((f, i) => {
        const common = {
          id: prefix + f.key,
          name: f.key,
          required: f.required,
          defaultValue: values[f.key] ?? "",
          className: "input",
        };
        return (
          <div key={f.key} className={f.type === "textarea" || f.type === "photo" ? "sm:col-span-2" : ""}>
            <label className="label" htmlFor={prefix + f.key}>
              {t(f.label)} {f.required && <span className="text-bad">*</span>}
            </label>
            {f.type === "photo" ? (
              <PhotoInput name={f.key} defaultValue={(values[f.key] as number | null | undefined) ?? null} />
            ) : f.type === "textarea" ? (
              <textarea {...common} rows={2} />
            ) : f.type === "project" ? (
              <select {...common}>
                <option value="">{t("មិនបញ្ជាក់")}</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            ) : f.type === "customer" ? (
              <select {...common}>
                <option value="">{t("អតិថិជនទូទៅ")}</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{[c.name, c.phone].filter(Boolean).join(", ")}</option>
                ))}
              </select>
            ) : f.type === "select" ? (
              <select {...common}>
                {Object.entries(f.options ?? {}).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}
              </select>
            ) : f.type === "date" ? (
              <DateInput id={prefix + f.key} name={f.key} required={f.required} defaultValue={String(values[f.key] ?? "")} />
            ) : (
              <input
                {...common}
                type={f.type}
                {...(f.type === "number" && { min: f.positive ? (f.money ? 0.01 : 0.001) : 0, step: "any", inputMode: "decimal" as const })}
                {...(lists[i] && { list: `${prefix}${f.key}-list`, autoComplete: "off" })}
              />
            )}
            {lists[i] && (
              <datalist id={`${prefix}${f.key}-list`}>
                {lists[i].map((v) => (
                  <option key={v} value={v} />
                ))}
              </datalist>
            )}
            {f.hint && <p className="mt-1 text-sm text-soft">{t(f.hint)}</p>}
          </div>
        );
      })}
    </div>
  );
}
