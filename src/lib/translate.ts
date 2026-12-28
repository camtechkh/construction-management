import en from "@/i18n/en.json";
import km from "@/i18n/km.json";
import type { Params } from "./errors";

export type Locale = "km" | "en";
const TEXT: Record<Locale, Record<string, string>> = { km, en };

type Named = { nameKh?: string | null; nameEn?: string | null; name?: string | null } | null | undefined;
export type T = ((key: string, params?: Params) => string) & { locale: Locale; /** A record's own name in the chosen language. */ nameOf: (r: Named) => string; has: (key: string) => boolean };

/** Values that start with "@" are keys themselves, so a message can name a field or a status. */
export function translator(locale: Locale): T {
  const find = (key: string) => TEXT[locale][key] ?? TEXT.en[key];
  const t = ((key: string, params?: Params) =>
    (find(key) ?? key).replace(/\{(\w+)\}/g, (_, k) => {
      const v = params?.[k];
      return typeof v === "string" && v.startsWith("@") ? t(v.slice(1)) : String(v ?? "");
    })) as T;
  t.locale = locale;
  t.has = (key) => find(key) !== undefined;
  t.nameOf = (r) => (r ? (locale === "km" ? r.nameKh || r.nameEn : r.nameEn || r.nameKh) || r.name || "" : "");
  return t;
}
