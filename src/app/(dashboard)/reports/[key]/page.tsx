import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { flat } from "@/components/shared/pages";
import { orNotFound } from "@/components/shared/document-view";
import { ReportBar } from "@/components/tables/report-bar";
import { cellText, numeric } from "@/components/tables/data-table";
import { ExportMenu } from "@/components/tables/export-menu";
import { requirePage } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { today } from "@/lib/utils";
import { reportDates, REPORTS, runReport } from "@/modules/reports";

export default async function Page({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePage("reports.view");
  const [t, { key }, query] = [await getT(), await params, await flat(searchParams)];
  if (!Object.hasOwn(REPORTS, key)) notFound();
  const r = await orNotFound(runReport(key, query, user, t));
  const def = REPORTS[key];
  const { from, to } = reportDates(def, query);
  const empty = r.sections.every((s) => !s.rows.length);
  return (
    <>
      <PageHeader title={r.title} note={r.period} back={{ href: "/reports", label: t("nav.reports") }}><ExportMenu print={`/print/report/${key}`} excel={`/api/export/report/${key}`} /></PageHeader>
      <ReportBar range={def.dates === "range"} from={from} to={to} today={today()} lookups={(def.params ?? []).map((p) => ({ ...p, label: t(`f.${p.name}`) }))} />
      {r.note && <p className="mb-3 text-muted-foreground">{r.note}</p>}
      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="grid-table">
          <thead><tr>{r.columns.map((c) => <th key={c.key} className={numeric(c) ? "n" : ""}>{c.label}</th>)}</tr></thead>
          {r.sections.map((s, i) => (
            <tbody key={i} className="[&_tr:last-child_td]:border-b!">
              {s.title && <tr><td colSpan={r.columns.length} className="bg-accent/50 font-semibold">{s.title}</td></tr>}
              {s.rows.map((row, j) => <tr key={j} className={row.strong ? "font-medium" : ""}>{r.columns.map((c, k) => { const text = cellText(c, row.cells[c.key], t); return <td key={c.key} className={numeric(c) ? "n" : c.type !== "text" ? "whitespace-nowrap" : ""}>{row.href && k === 0 ? <Link className="link" href={row.href}>{text || "-"}</Link> : text}</td>; })}</tr>)}
              {s.total && !empty && <tr className="bg-muted font-semibold">{r.columns.map((c) => <td key={c.key} className={numeric(c) ? "n" : ""}>{cellText(c, s.total![c.key], t)}</td>)}</tr>}
            </tbody>
          ))}
          {empty && <tbody><tr><td colSpan={r.columns.length} className="py-10 text-center text-muted-foreground">{t("empty")}</td></tr></tbody>}
        </table>
      </div>
    </>
  );
}
