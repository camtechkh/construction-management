import { en } from "./en";

export type Lang = "km" | "en";
export type T = (text: string, ...values: (string | number | null | undefined)[]) => string;

/** The Khmer text is the key; English comes from lib/en.ts. {0}, {1}… are filled with the values. */
export const makeT =
  (lang: Lang): T =>
  (text, ...values) =>
    ((lang === "en" && en[text]) || text).replace(/\{(\d)\}/g, (_, i) => String(values[Number(i)] ?? ""));
