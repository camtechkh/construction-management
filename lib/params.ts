import { notFound } from "next/navigation";

export type Search = Promise<Record<string, string | string[] | undefined>>;
export type IdParams = { params: Promise<{ id: string }> };

export async function readId(params: Promise<{ id: string }>): Promise<number> {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) notFound();
  return id;
}

/** The named search parameters as trimmed strings, leaving out empty ones, plus the page number. */
export async function readSearch(search: Search, keys: string[]) {
  const raw = await search;
  const params: Record<string, string> = {};
  for (const k of keys) {
    const v = raw[k];
    if (typeof v === "string" && v.trim()) params[k] = v.trim();
  }
  const page = Math.min(100000, Math.max(1, Math.trunc(Number(raw.page)) || 1));
  return { params, page };
}

export const like = (s: string | undefined) => (s ? `%${s.replace(/[\\%_]/g, "\\$&")}%` : null);

export const asId = (s: string | undefined) => (s && /^\d{1,9}$/.test(s) ? Number(s) : null);

export const asDate = (s: string | undefined) => (s && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d)$|^\d{4}-(0[13-9]|1[0-2])-30$|^\d{4}-(0[13578]|1[02])-31$/.test(s) ? s : null);
