import { z } from "zod";
import { AppError } from "@/lib/errors";
import { isIsoDate, toDate } from "@/lib/utils";
import type { FieldDef } from "@/types/defs";

type Values = Record<string, unknown>;
const label = (f: FieldDef) => `@${f.label ?? `f.${f.name}`}`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

export const isShown = (f: FieldDef, values: Values) => !f.showIf || f.showIf.in.includes(String(values[f.showIf.field] ?? ""));

function rule(f: FieldDef): z.ZodType {
  const text = z.string().trim();
  switch (f.type) {
    case "number":
      return text.regex(new RegExp(`^\\d{1,13}(\\.\\d{1,${f.places ?? 2}})?$`), "BAD_NUMBER").refine((v) => !f.positive || Number(v) > 0, "NOT_POSITIVE");
    case "integer":
      return text.regex(/^\d{1,7}$/, "BAD_NUMBER").refine((v) => !f.positive || Number(v) > 0, "NOT_POSITIVE").transform(Number);
    case "date":
      return text.refine((v) => isIsoDate(v) && v >= "2000-01-01" && v <= "2100-12-31", "BAD_DATE").transform(toDate);
    case "select":
      return z.enum(f.options!.values as [string, ...string[]], "BAD_CHOICE");
    case "lookup":
      return text.refine(isUuid, "BAD_CHOICE");
    default:
      return text.max(f.max ?? (f.type === "textarea" ? 2000 : 200), "TOO_LONG");
  }
}

/**
 * Checks what came from the browser against the definition of the form. Fields the form
 * does not have are dropped, hidden ones are emptied, and nothing else gets through.
 */
export function parseFields(fields: FieldDef[], input: unknown, path = "", line?: number): Values {
  const source = z.record(z.string(), z.unknown()).parse(input ?? {}) as Values;
  const out: Values = {};
  for (const f of fields) {
    const at = path + f.name;
    const params = { field: label(f), line: line ?? 0 };
    const fail = (code: string) => new AppError(line === undefined ? code : `LINE_${code}`, params, at);
    let raw = source[f.name];
    if (f.type === "checkbox") {
      out[f.name] = isShown(f, source) && (raw === true || raw === "true");
      continue;
    }
    if (typeof raw === "number") raw = String(raw);
    if (typeof raw === "string" && (f.type === "number" || f.type === "integer")) raw = raw.replaceAll(",", "");
    const empty = raw === undefined || raw === null || (typeof raw === "string" && !raw.trim());
    if (!isShown(f, source) || empty) {
      if (isShown(f, source) && f.required) throw fail("REQUIRED");
      if (typeof f.default === "string" && (f.type === "number" || f.type === "integer")) out[f.name] = f.type === "integer" ? Number(f.default) : f.default;
      else if (f.type === "select" && f.default !== undefined) out[f.name] = f.default;
      else out[f.name] = null;
      continue;
    }
    const result = rule(f).safeParse(raw);
    if (!result.success) {
      const code = result.error.issues[0].message;
      throw fail(["BAD_NUMBER", "NOT_POSITIVE", "BAD_DATE", "BAD_CHOICE", "TOO_LONG"].includes(code) ? code : "BAD_VALUE");
    }
    out[f.name] = result.data;
  }
  return out;
}

export const MIN_PASSWORD = 8;
export const userSchema = z.object({
  name: z.string().trim().min(1, "REQUIRED").max(100),
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,30}$/, "BAD_USERNAME"),
  email: z.union([z.literal(""), z.email("BAD_EMAIL")]).optional().transform((v) => v || null),
  phone: z.string().trim().max(40).optional().transform((v) => v || null),
  role: z.enum(["ADMIN", "STAFF"]),
  password: z.string().min(MIN_PASSWORD, "SHORT_PASSWORD").max(200),
});

export function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const r = schema.safeParse(input);
  if (r.success) return r.data;
  const issue = r.error.issues[0];
  const field = String(issue.path[0] ?? "");
  throw new AppError(/^[A-Z_]+$/.test(issue.message) ? issue.message : "BAD_VALUE", { field: `@f.${field}`, min: MIN_PASSWORD }, field);
}
