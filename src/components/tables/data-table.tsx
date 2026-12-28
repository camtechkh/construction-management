import Link from "next/link";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown, ImageOff } from "lucide-react";
import type { ReactNode } from "react";
import { Status } from "@/components/shared/status";
import type { T } from "@/lib/translate";
import { cn, formatDate, formatDateTime, formatMoney, formatNumber } from "@/lib/utils";
import type { Cell, Column, ListParams, ListResult, Row } from "@/types/list";

export const numeric = (c: Column) => c.type === "number" || c.type === "money";
export function cellText(c: Column, v: Cell | undefined, t: T): string {
  if (v === null || v === undefined || v === "") return "";
  switch (c.type) {
    case "date": return formatDate(String(v));
    case "datetime": return formatDateTime(String(v));
    case "number": return formatNumber(v);
    case "money": return formatMoney(v);
    case "status": return t(`status.${v}`);
    default: return String(v);
  }
}

export function CellView({ c, row, t, link }: { c: Column; row: Pick<Row, "cells" | "href">; t: T; link?: boolean }) {
  const v = row.cells[c.key];
  if (c.type === "image")
    // eslint-disable-next-line @next/next/no-img-element
    return v ? <img src={`/api/files/${v}`} alt="" loading="lazy" className="size-10 rounded border object-cover" /> : <span className="grid size-10 place-items-center rounded border text-muted-foreground"><ImageOff className="size-4" aria-hidden /></span>;
  if (v === null || v === undefined || v === "") return link && row.href ? <Link className="link" href={row.href}>-</Link> : null;
  if (c.type === "status") return <Status value={String(v)} label={t(`status.${v}`)} />;
  const text = cellText(c, v, t);
  if (link && row.href) return <Link href={row.href} className="link whitespace-nowrap">{text}</Link>;
  return c.type === "text" ? <span className={cn(text.length > 40 ? "block min-w-56" : text.length > 12 && "block min-w-36")}>{text}</span> : <span className="whitespace-nowrap">{text}</span>;
}

type Props = { list: ListResult; params: ListParams; path: string; t: T; actions?: (r: Row) => ReactNode; empty?: ReactNode; /** Shown inside another page: no sorting or pages. */ simple?: boolean };

export function DataTable({ list, params, path, t, actions, empty, simple }: Props) {
  const { columns, rows, total, page, pageSize } = list;
  const to = (change: ListParams) => `${path}?${new URLSearchParams(Object.entries({ ...params, ...change }).filter((e): e is [string, string] => !!e[1]))}`;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const first = columns.find((c) => c.type !== "image")?.key;
  return (
    <div>
      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="grid-table">
          <thead>
            <tr>
              {columns.map((c) => {
                const on = params.sort === c.key;
                const Arrow = on ? (params.dir === "desc" ? ArrowDown : ArrowUp) : ChevronsUpDown;
                return (
                  <th key={c.key} className={numeric(c) ? "n" : ""} aria-sort={on ? (params.dir === "desc" ? "descending" : "ascending") : undefined}>
                    {c.sortable && !simple ? (
                      <Link href={to({ sort: c.key, dir: on && params.dir !== "desc" ? "desc" : undefined, page: undefined })} scroll={false} prefetch={false} className="inline-flex items-center gap-1 hover:text-primary">{c.label}<Arrow className={cn("size-3.5", !on && "text-muted-foreground/60")} aria-hidden /></Link>
                    ) : c.label}
                  </th>
                );
              })}
              {actions && <th className="text-center">{t("actions")}</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                {columns.map((c, i) => <td key={c.key} className={cn(numeric(c) && "n", r.alert && i === 0 && "shadow-[inset_3px_0_0_0_var(--warn)]")}><CellView c={c} row={r} t={t} link={c.key === first} /></td>)}
                {actions && <td className="text-center whitespace-nowrap">{actions(r)}</td>}
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={columns.length + (actions ? 1 : 0)} className="py-10 text-center text-muted-foreground">{empty ?? t("empty")}</td></tr>}
          </tbody>
          {list.totals && !simple && (
            <tfoot><tr>{columns.map((c, i) => <td key={c.key} className={numeric(c) ? "n" : ""}>{i === 0 ? t(pages > 1 ? "pageTotal" : "total") : c.key in list.totals! ? cellText(c, list.totals![c.key], t) : ""}</td>)}{actions && <td />}</tr></tfoot>
          )}
        </table>
      </div>
      {!simple && (
        <nav aria-label={t("pages")} className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 print:hidden">
          <span className="text-muted-foreground">{t("rows", { from: total ? (page - 1) * pageSize + 1 : 0, to: Math.min(page * pageSize, total), total: formatNumber(total) })}</span>
          <span className="flex gap-1">{[20, 50, 100].map((n) => <Link key={n} prefetch={false} scroll={false} href={to({ size: n === 20 ? undefined : String(n), page: undefined })} aria-current={n === pageSize || undefined} className={cn("rounded border px-2 py-0.5", n === pageSize ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-accent")}>{n}</Link>)}</span>
          {pages > 1 && (
            <span className="ml-auto flex items-center gap-1">
              <Step href={page > 1 ? to({ page: String(page - 1) }) : null} label={t("previous")}><ChevronLeft className="size-5" /></Step>
              <span className="px-2 tabular-nums">{page} / {pages}</span>
              <Step href={page < pages ? to({ page: String(page + 1) }) : null} label={t("next")}><ChevronRight className="size-5" /></Step>
            </span>
          )}
        </nav>
      )}
    </div>
  );
}
function Step({ href, label, children }: { href: string | null; label: string; children: ReactNode }) {
  const style = "grid size-10 place-items-center rounded-md border bg-card";
  return href ? <Link href={href} aria-label={label} className={cn(style, "hover:bg-accent")}>{children}</Link> : <span aria-hidden className={cn(style, "opacity-40")}>{children}</span>;
}
