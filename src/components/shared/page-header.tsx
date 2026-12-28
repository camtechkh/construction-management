import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

export function PageHeader({ title, back, note, children }: { title: ReactNode; back?: { href: string; label: string }; note?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {back && <Link href={back.href} className="mb-1 inline-flex items-center gap-1 text-muted-foreground hover:text-primary print:hidden"><ArrowLeft className="size-4" aria-hidden /> {back.label}</Link>}
        <h1 className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xl font-semibold sm:text-2xl">{title}</h1>
        {note && <div className="mt-1 text-muted-foreground">{note}</div>}
      </div>
      <div className="flex flex-wrap items-center gap-2 print:hidden">{children}</div>
    </div>
  );
}
export function Panel({ title, action, children, className }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-lg border bg-card p-4 ${className ?? ""}`}>
      {title && <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="text-base font-semibold">{title}</h2>{action}</div>}
      {children}
    </section>
  );
}
export function Details({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2 xl:grid-cols-3">
      {rows.filter(([, v]) => v !== null && v !== undefined && v !== "").map(([k, v]) => <div key={k} className="min-w-0 border-b pb-1.5"><dt className="text-xs text-muted-foreground">{k}</dt><dd className="font-medium [overflow-wrap:anywhere] whitespace-pre-line">{v}</dd></div>)}
    </dl>
  );
}
