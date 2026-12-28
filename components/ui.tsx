import { getT } from "@/lib/i18n";
import { ChevronLeft, ChevronRight, FileSpreadsheet, FileText, Image as ImageIcon, Printer, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import Link from "./link";
import type { Tone } from "@/lib/format";

type HeaderProps = { title: ReactNode; sub?: ReactNode; icon?: LucideIcon; children?: ReactNode };

export function PageHeader({ title, sub, icon: Icon, children }: HeaderProps) {
  return (
    <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-3">
        {Icon && (
          <span className="mt-0.5 grid size-11 shrink-0 place-items-center rounded-lg bg-frame text-white">
            <Icon aria-hidden className="size-6" />
          </span>
        )}
        <div className="min-w-0">
          <h1 className="break-words">{title}</h1>
          {sub && <p className="text-soft">{sub}</p>}
        </div>
      </div>
      {children && <div className="flex max-w-full min-w-0 flex-wrap gap-2">{children}</div>}
    </header>
  );
}

const TONES: Record<Tone, string> = {
  ok: "bg-ok/10 text-ok",
  info: "bg-info/10 text-info",
  warn: "bg-warn/12 text-warn",
  bad: "bg-bad/10 text-bad",
  muted: "bg-ink/8 text-soft",
};

export function Badge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`inline-block rounded px-2 text-sm leading-6 whitespace-nowrap ${TONES[tone]}`}>{children}</span>;
}

/** A row of key figures above a list. */
export function Totals({ items }: { items: [string, string][] }) {
  return (
    <dl className="mb-4 grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-3">
      {items.map(([label, value]) => (
        <div key={label} className="flex items-baseline justify-between gap-3 bg-white px-4 py-3 sm:block">
          <dt className="text-sm text-soft">{label}</dt>
          <dd className="text-xl font-semibold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Table({ children, empty }: { children: ReactNode; empty?: ReactNode }) {
  if (empty) return <div className="card text-soft">{empty}</div>;
  return (
    <div className="overflow-x-auto rounded-lg border border-[#b9c5c2] bg-white">
      <table className="tbl">{children}</table>
    </div>
  );
}

export function Details({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {items.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-sm text-soft">{k}</dt>
          <dd className="break-words whitespace-pre-line">{v ?? "–"}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Picture, PDF, Excel and print of a list, with the filters now in use. */
export async function ExportBar({ kind, params = {} }: { kind: string; params?: Record<string, string> }) {
  const t = await getT();
  const paper = (go: string) => `/print/${kind}?${new URLSearchParams({ ...params, ...(go && { go }) })}`;
  const item = "flex min-h-11 items-center gap-1.5 px-3 font-medium whitespace-nowrap hover:bg-paper";
  return (
    <div role="group" aria-label={t("ទាញចេញ")} className="flex max-w-full divide-x divide-line overflow-x-auto rounded-md border border-line bg-white">
      <Link className={item} href={paper("image")}><ImageIcon aria-hidden className="size-5 text-info" /> {t("រូបភាព")}</Link>
      <a className={item} href={`/export/${kind}?${new URLSearchParams(params)}`}><FileSpreadsheet aria-hidden className="size-5 text-ok" /> Excel</a>
      <Link className={item} href={paper("pdf")}><FileText aria-hidden className="size-5 text-bad" /> PDF</Link>
      <Link className={item} href={paper("")} title={t("បោះពុម្ព")} aria-label={t("បោះពុម្ព")}><Printer aria-hidden className="size-5" /></Link>
    </div>
  );
}

export const PAGE_SIZE = 50;

export async function Pager({ path, params, page, total }: { path: string; params: Record<string, string>; page: number; total: number }) {
  const t = await getT();
  const last = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (last === 1) return null;
  const href = (p: number) => `${path}?${new URLSearchParams({ ...params, page: String(p) })}`;
  return (
    <nav className="mt-4 flex items-center justify-between gap-3" aria-label={t("ទំព័រ")}>
      {page > 1 ? <Link className="btn" href={href(page - 1)}><ChevronLeft aria-hidden /> {t("ទំព័រមុន")}</Link> : <span />}
      <span className="text-soft">{t("ទំព័រ")}{" "}{page} / {last}</span>
      {page < last ? <Link className="btn" href={href(page + 1)}>{t("ទំព័របន្ទាប់")} <ChevronRight aria-hidden /></Link> : <span />}
    </nav>
  );
}
