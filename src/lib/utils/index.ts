import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

const TIME_ZONE = "Asia/Phnom_Penh";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Today in Cambodia as YYYY-MM-DD, wherever the server runs. */
export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(new Date());
export const toDate = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
export const isoDate = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (iso: string, days: number) => isoDate(new Date(toDate(iso).getTime() + days * 86_400_000));
export const isIsoDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(toDate(s).getTime()) && isoDate(toDate(s)) === s;

/** 28-Dec-2026 */
export function formatDate(value: Date | string | null | undefined) {
  if (!value) return "";
  const iso = typeof value === "string" ? value.slice(0, 10) : isoDate(value);
  const [y, m, d] = iso.split("-");
  return `${d}-${MONTHS[Number(m) - 1]}-${y}`;
}

/** 28-Dec-2026 14:05, Cambodia time */
export function formatDateTime(value: Date | string | null | undefined) {
  if (!value) return "";
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(value))
      .map((x) => [x.type, x.value]),
  );
  return `${p.day}-${MONTHS[Number(p.month) - 1]}-${p.year} ${p.hour}:${p.minute}`;
}

type Numeric = number | string | { toString(): string } | null | undefined;
export function formatNumber(value: Numeric, digits = 3) {
  if (value === null || value === undefined || value === "") return "";
  return Number(value.toString()).toLocaleString("en-US", { maximumFractionDigits: digits });
}
export function formatMoney(value: Numeric, currency = "USD") {
  if (value === null || value === undefined || value === "") return "";
  const n = Number(value.toString());
  if (currency === "KHR") return `${n.toLocaleString("en-US", { maximumFractionDigits: 0 })} ៛`;
  const text = Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return n < 0 && text !== "0.00" ? `($${text})` : `$${text}`;
}

type Plain<T> = T extends Date ? string : T extends { toFixed(n?: number): string; s: number } ? string : T extends (infer U)[] ? Plain<U>[] : T extends object ? { [K in keyof T]: Plain<T[K]> } : T;

/** Database records as plain data for the browser: Decimal to text, dates to ISO text. */
export function plain<T>(value: T): Plain<T> {
  const walk = (v: unknown): unknown => {
    if (v instanceof Date) {
      const iso = v.toISOString();
      return iso.endsWith("T00:00:00.000Z") ? iso.slice(0, 10) : iso;
    }
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") {
      if (typeof (v as { toFixed?: unknown }).toFixed === "function") return v.toString();
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    }
    return v;
  };
  return walk(value) as Plain<T>;
}
