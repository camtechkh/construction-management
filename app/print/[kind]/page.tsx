import { pageTitle } from "@/lib/i18n";
import { notFound } from "next/navigation";
import { PrintView } from "@/components/print-view";
import { requireUser } from "@/lib/auth";
import { getBusiness } from "@/lib/business";
import { time, today } from "@/lib/format";
import type { Search } from "@/lib/params";
import { buildReport, forPaper } from "@/lib/reports";

export const generateMetadata = pageTitle("ទាញចេញ");

const MAX_ROWS = 2000;

export default async function Print({ params, searchParams }: { params: Promise<{ kind: string }>; searchParams: Search }) {
  const [user, business, { kind }, raw] = await Promise.all([requireUser(), getBusiness(), params, searchParams]);
  const search = Object.fromEntries(Object.entries(raw).filter((e): e is [string, string] => typeof e[1] === "string" && !!e[1]));
  const { go, ...filters } = search;
  const report = await buildReport(kind, filters, user, MAX_ROWS);
  if (!report) notFound();
  return (
    <PrintView
      report={forPaper(report)}
      business={business}
      printedAt={time(new Date())}
      file={report.file ?? `${kind}-${today()}`}
      excel={`/export/${kind}?${new URLSearchParams(filters)}`}
      go={go === "image" || go === "pdf" ? go : undefined}
      full={report.sections.some((s) => s.rows.length === MAX_ROWS)}
    />
  );
}
