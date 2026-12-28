import { PrintView } from "@/components/print/print-view";
import { orNotFound } from "@/components/shared/document-view";
import { flat } from "@/components/shared/pages";
import { cellText, numeric } from "@/components/tables/data-table";
import { requirePage } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { goOf, letterhead } from "@/lib/paper";
import { today } from "@/lib/utils";
import { REPORTS, runReport } from "@/modules/reports";

export default async function Page({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePage("reports.view");
  const [t, { key }, query] = [await getT(), await params, await flat(searchParams)];
  const [r, head] = await Promise.all([orNotFound(runReport(key, query, user, t)), letterhead(t)]);
  const columns = r.columns.map((c) => ({ label: c.label, right: numeric(c) }));
  const search = new URLSearchParams(Object.entries(query).filter((e): e is [string, string] => !!e[1] && e[0] !== "go")).toString();
  return (
    <PrintView
      {...head} go={goOf(query.go)} file={`${key}-${today()}`} excel={`/api/export/report/${key}?${search}`} note={r.note}
      paper={{
        title: r.title, sub: r.period, signatures: REPORTS[key].group === "statement" ? [t("sign.accountant"), t("sign.manager")] : undefined,
        sections: r.sections.map((s) => ({ heading: s.title, columns, rows: s.rows.map((x) => r.columns.map((c) => cellText(c, x.cells[c.key], t))), foot: s.total && r.columns.map((c) => cellText(c, s.total![c.key], t)) })),
      }}
    />
  );
}
