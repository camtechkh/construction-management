import { getT } from "@/lib/i18n";
import type { Field, Values } from "@/lib/fields";
import { query } from "@/lib/db";
import { DateInput } from "./date-input";
import { PhotoInput } from "./photo-input";

const SUGGEST = {
  material_categories: "SELECT DISTINCT category AS v FROM materials WHERE category IS NOT NULL AND NOT archived ORDER BY 1",
  tool_categories: "SELECT DISTINCT category AS v FROM tools WHERE category IS NOT NULL AND NOT archived ORDER BY 1",
  brands: "SELECT DISTINCT brand AS v FROM materials WHERE brand IS NOT NULL AND NOT archived ORDER BY 1",
  suppliers: "SELECT DISTINCT supplier AS v FROM materials WHERE supplier IS NOT NULL AND NOT archived ORDER BY 1",
  units: "SELECT DISTINCT unit AS v FROM materials WHERE NOT archived ORDER BY 1",
};

export async function Fields({ fields, values = {} }: { fields: Field[]; values?: Values }) {
  const t = await getT();
  const projects = fields.some((f) => f.type === "project")
    ? await query("SELECT id, name FROM projects WHERE NOT archived OR id = $1 ORDER BY name", [values.project_id ?? 0])
    : [];
  const lists = await Promise.all(
    fields.map(async (f) => (f.suggest ? (await query(SUGGEST[f.suggest])).map((r) => r.v as string) : null)),
  );
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {fields.map((f, i) => {
        const common = {
          id: f.key,
          name: f.key,
          required: f.required,
          defaultValue: values[f.key] ?? "",
          className: "input",
        };
        return (
          <div key={f.key} className={f.type === "textarea" || f.type === "photo" ? "sm:col-span-2" : ""}>
            <label className="label" htmlFor={f.key}>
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
            ) : f.type === "date" ? (
              <DateInput id={f.key} name={f.key} required={f.required} defaultValue={String(values[f.key] ?? "")} />
            ) : (
              <input
                {...common}
                type={f.type}
                {...(f.type === "number" && { min: f.positive ? 0.001 : 0, step: "any", inputMode: "decimal" as const })}
                {...(lists[i] && { list: `${f.key}-list`, autoComplete: "off" })}
              />
            )}
            {lists[i] && (
              <datalist id={`${f.key}-list`}>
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
