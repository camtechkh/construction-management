import Link from "./link";
import type { ReactNode } from "react";
import type { Tone } from "@/lib/format";

export function PageHeader({ title, sub, children }: { title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="break-words">{title}</h1>
        {sub && <p className="text-soft">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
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

export function ExportLink({ kind, params = {} }: { kind: string; params?: Record<string, string> }) {
  return <Link className="btn" href={`/print/${kind}?${new URLSearchParams(params)}`}>ទាញចេញ / បោះពុម្ព</Link>;
}

export const PAGE_SIZE = 50;

export function Pager({ path, params, page, total }: { path: string; params: Record<string, string>; page: number; total: number }) {
  const last = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (last === 1) return null;
  const href = (p: number) => `${path}?${new URLSearchParams({ ...params, page: String(p) })}`;
  return (
    <nav className="mt-4 flex items-center justify-between gap-3" aria-label="ទំព័រ">
      {page > 1 ? <Link className="btn" href={href(page - 1)}>ទំព័រមុន</Link> : <span />}
      <span className="text-soft">ទំព័រ {page} / {last}</span>
      {page < last ? <Link className="btn" href={href(page + 1)}>ទំព័របន្ទាប់</Link> : <span />}
    </nav>
  );
}

/** Search bar for list pages: a plain GET form, so a filtered list can be bookmarked. */
export function Filters({ children }: { children: ReactNode }) {
  return (
    <form className="mb-4 flex flex-wrap items-end gap-2">
      {children}
      <button className="btn">ស្វែងរក</button>
    </form>
  );
}
