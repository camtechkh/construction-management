import "server-only";
import type { T } from "@/lib/translate";
import type { SessionUser } from "@/lib/permissions";
import { formatDate, formatMoney, formatNumber, isIsoDate } from "@/lib/utils";
import { isUuid } from "@/lib/validations";
import type { FieldDef } from "@/types/defs";
import { lookup } from "./lookups";
import { MASTERS } from "./masters";

const MONEY = ["salePrice", "contractValue", "budgetAmount"];

/** Saved values as a person would write them: names for links, words for choices, 28-Dec-2026 for dates. */
export async function describe(type: string, data: unknown, user: SessionUser, t: T): Promise<Record<string, string>> {
  if (!data || typeof data !== "object") return {};
  const fields: FieldDef[] = Object.hasOwn(MASTERS, type) ? MASTERS[type as "material"].fields : [];
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(data as Record<string, unknown>)) {
    const f = fields.find((x) => x.name === k);
    const text = v === null || v === undefined || v === "" ? "" : typeof v === "object" ? JSON.stringify(v, null, 1) : String(v);
    if (!text) out[k] = "";
    else if (f?.type === "lookup" && isUuid(text)) out[k] = (await lookup(f.lookup!, "", user, t, text).catch(() => []))[0]?.label ?? text;
    else if (f?.type === "select") out[k] = t(`${f.options!.prefix}.${text}`);
    else if (f?.type === "number") out[k] = MONEY.includes(k) && Number.isInteger(Math.round(Number(text) * 1e6) / 1e4) ? formatMoney(text) : formatNumber(text, 6);
    else if (isIsoDate(text.slice(0, 10)) && (text.length === 10 || text.endsWith("T00:00:00.000Z"))) out[k] = formatDate(text.slice(0, 10));
    else if (typeof v === "boolean") out[k] = t(v ? "yes" : "no");
    else if (t.has(`status.${text}`)) out[k] = t(`status.${text}`);
    else out[k] = text;
  }
  return out;
}
export const fieldLabel = (type: string, key: string, t: T) => {
  const f = Object.hasOwn(MASTERS, type) ? MASTERS[type as "material"].fields.find((x) => x.name === key) : undefined;
  const label = f?.label ?? `f.${key}`;
  return t.has(label) ? t(label) : key;
};
