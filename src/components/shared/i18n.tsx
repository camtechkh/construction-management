"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { translator, type Locale, type T } from "@/lib/translate";
import type { ActionError } from "@/lib/errors";

const Context = createContext<T | null>(null);

export function I18n({ locale, children }: { locale: Locale; children: ReactNode }) {
  const t = useMemo(() => translator(locale), [locale]);
  return <Context value={t}>{children}</Context>;
}
export function useT() {
  const t = useContext(Context);
  if (!t) throw new Error("useT needs <I18n>");
  return t;
}
export const errorText = (t: T, e: ActionError) => t(t.has(`err.${e.code}`) ? `err.${e.code}` : "err.UNEXPECTED", e.params);
