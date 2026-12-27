import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PrintView } from "@/components/print-view";
import { requireUser } from "@/lib/auth";
import { getBusiness } from "@/lib/business";
import { time, today } from "@/lib/format";
import type { Search } from "@/lib/params";
import { buildReport, forPaper } from "@/lib/reports";

export const metadata: Metadata = { title: "ទាញចេញ" };

const MAX_ROWS = 2000;

export default async function Print({ params, searchParams }: { params: Promise<{ kind: string }>; searchParams: Search }) {
  const [user, business, { kind }, raw] = await Promise.all([requireUser(), getBusiness(), params, searchParams]);
  const search = Object.fromEntries(Object.entries(raw).filter((e): e is [string, string] => typeof e[1] === "string" && !!e[1]));
  const report = await buildReport(kind, search, user, MAX_ROWS);
  if (!report) notFound();
  return (
    <PrintView
      report={forPaper(report)}
      business={business}
      printedAt={time(new Date())}
      file={`${kind}-${today()}`}
      csv={`/export/${kind}?${new URLSearchParams(search)}`}
      full={report.sections.some((s) => s.rows.length === MAX_ROWS)}
    />
  );
}
