"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Business } from "@/lib/business";
import type { Report, Section } from "@/lib/reports";

// Portrait paper at 96 pixels per inch.
const PAPER = {
  A4: { width: 794, height: 1122, pad: 38, font: 12.5 },
  A5: { width: 559, height: 793, pad: 26, font: 10.5 },
} as const;
type Size = keyof typeof PAPER;

/** Dates, numbers and codes stay on one line. */
const SHORT = /^[\x21-\x7e]{1,12}$/;

type Part = { section: number; from: number; to: number };
type Layout = { size: Size; pages: Part[][]; widths: number[][] };

type Props = { report: Report; business: Business; printedAt: string; file: string; csv: string; full: boolean };

export function PrintView({ report, business, printedAt, file, csv, full }: Props) {
  const router = useRouter();
  const [size, setSize] = useState<Size>("A4");
  const [layout, setLayout] = useState<Layout | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const measure = useRef<HTMLDivElement>(null);
  const sheets = useRef<HTMLDivElement>(null);
  const paper = PAPER[size];
  const sections = report.sections.map((s) => (size === "A5" ? narrow(s) : s));

  // Lay everything out once off-screen, read the real row heights, then deal the rows onto pages.
  useEffect(() => {
    let stale = false;
    const run = async () => {
      const root = measure.current;
      if (!root) return;
      await document.fonts.ready;
      await Promise.all([...root.querySelectorAll("img")].map((i) => i.decode().catch(() => {})));
      if (!stale) setLayout(paginate(root, size));
    };
    run();
    return () => {
      stale = true;
    };
  }, [size, report]);

  const ready = layout?.size === size;
  const pages = ready ? layout.pages : [];

  async function saveImages() {
    setBusy(true);
    setError("");
    try {
      const { domToBlob } = await import("modern-screenshot");
      const nodes = [...sheets.current!.querySelectorAll<HTMLElement>(".sheet")];
      for (const [i, node] of nodes.entries()) {
        const blob = await domToBlob(node, { scale: 2, type: "image/png", backgroundColor: "#ffffff" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${file}-${size}${nodes.length > 1 ? `-${i + 1}` : ""}.png`;
        a.click();
        await new Promise((r) => setTimeout(r, 300)); // browsers drop downloads fired back to back
        URL.revokeObjectURL(url);
      }
    } catch {
      setError("មិនអាចបង្កើតរូបភាពបានទេ។ សូមប្រើ «បោះពុម្ព / PDF» ជំនួស។");
    }
    setBusy(false);
  }

  const style = { width: paper.width, padding: paper.pad, fontSize: paper.font };
  const head = <SheetHead report={report} business={business} printedAt={printedAt} />;

  return (
    <div className="min-h-dvh bg-[#dfe5e3] print:bg-white">
      <style>{`@page { size: ${size} portrait; margin: 0; }`}</style>
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-line bg-white p-3 print:hidden">
        <button className="btn" onClick={() => (history.length > 1 ? router.back() : router.push("/"))}>ត្រឡប់</button>
        <div role="group" aria-label="ទំហំក្រដាស" className="flex">
          {(["A4", "A5"] as const).map((s) => (
            <button key={s} aria-pressed={s === size} className={`btn ${s === "A4" ? "rounded-r-none" : "rounded-l-none border-l-0"} ${s === size ? "bg-frame text-white" : ""}`} onClick={() => setSize(s)}>
              {s} បញ្ឈរ
            </button>
          ))}
        </div>
        <button className="btn btn-main" disabled={!ready} onClick={() => window.print()}>បោះពុម្ព / PDF</button>
        <button className="btn btn-main" disabled={!ready || busy} onClick={saveImages}>{busy ? "កំពុងបង្កើតរូប…" : "ទាញជារូបភាព"}</button>
        <a className="btn" href={csv}>Excel (CSV)</a>
        {ready && <span className="text-soft">{pages.length} ទំព័រ</span>}
        {full && <p className="w-full text-sm text-warn">បង្ហាញតែ 2,000 ជួរដំបូង។ សូមចម្រោះបញ្ជី ឬប្រើ Excel ដើម្បីបានទាំងអស់។</p>}
        {error && <p role="alert" className="w-full text-bad">{error}</p>}
      </div>

      <div aria-hidden className="h-0 overflow-hidden print:hidden">
        <div ref={measure} className="sheet" style={style}>
          {head}
          {sections.map((s, i) => <SheetTable key={i} section={s} from={0} to={s.rows.length} />)}
          <SheetFoot page={1} pages={1} />
        </div>
      </div>

      <div ref={sheets} className="space-y-4 overflow-x-auto p-4 print:space-y-0 print:overflow-visible print:p-0">
        {!ready && <p role="status" className="text-center">កំពុងរៀបចំទំព័រ…</p>}
        {pages.map((parts, p) => (
          <div key={p} className="sheet mx-auto flex flex-col shadow-md print:shadow-none" style={{ ...style, height: paper.height }}>
            {head}
            {parts.map((part) => (
              <SheetTable key={part.section} section={sections[part.section]} from={part.from} to={part.to} widths={layout!.widths[part.section]} />
            ))}
            <SheetFoot page={p + 1} pages={pages.length} />
          </div>
        ))}
      </div>
    </div>
  );
}

function narrow(s: Section): Section {
  const keep = s.columns.map((c) => !c.wide);
  return { ...s, columns: s.columns.filter((_, i) => keep[i]), rows: s.rows.map((r) => r.filter((_, i) => keep[i])) };
}

function paginate(root: HTMLElement, size: Size): Layout {
  const { height, pad } = PAPER[size];
  const h = (e: Element | null) => e?.getBoundingClientRect().height ?? 0;
  const room = height - pad * 2 - h(root.querySelector(".sheet-head")) - h(root.querySelector(".sheet-foot")) - 4;
  const pages: Part[][] = [[]];
  const widths: number[][] = [];
  let left = room;
  root.querySelectorAll(".sheet-section").forEach((el, section) => {
    widths.push([...el.querySelectorAll("th")].map((th) => th.getBoundingClientRect().width));
    const rows = [...el.querySelectorAll("tbody tr")].map(h);
    // Everything in the section that is not a row: its heading, the column titles and the gap below.
    const fixed = h(el) - rows.reduce((a, b) => a + b, 0) + 1;
    if (left < fixed + (rows[0] ?? 0) && pages.at(-1)!.length) {
      pages.push([]);
      left = room;
    }
    left -= fixed;
    let part: Part = { section, from: 0, to: 0 };
    pages.at(-1)!.push(part);
    rows.forEach((row, i) => {
      if (row > left && part.to > part.from) {
        part = { section, from: i, to: i };
        pages.push([part]);
        left = room - fixed;
      }
      left -= row;
      part.to = i + 1;
    });
  });
  return { size, pages, widths };
}

function SheetHead({ report, business, printedAt }: Pick<Props, "report" | "business" | "printedAt">) {
  return (
    <div className="sheet-head">
      <div className="sheet-business">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {business.logo && <img src={business.logo} alt="" />}
        <div>
          <strong>{business.name}</strong>
          {business.address && <p>{business.address}</p>}
          {business.phone && <p>ទូរស័ព្ទ៖ {business.phone}</p>}
        </div>
        <p className="sheet-printed">ថ្ងៃទាញចេញ<br />{printedAt}</p>
      </div>
      <p className="sheet-title">{report.title}</p>
      <p className="sheet-sub">{report.sub}</p>
    </div>
  );
}

function SheetTable({ section, from, to, widths }: { section: Section; from: number; to: number; widths?: number[] }) {
  return (
    <div className="sheet-section">
      {section.heading && <p className="sheet-heading">{section.heading}{from > 0 && " (ត)"}</p>}
      <table style={widths && { tableLayout: "fixed" }}>
        {widths && <colgroup>{widths.map((w, i) => <col key={i} style={{ width: w }} />)}</colgroup>}
        <thead>
          <tr>{section.columns.map((c, i) => <th key={i} className={c.right ? "r" : ""}>{c.label}</th>)}</tr>
        </thead>
        <tbody>
          {section.rows.slice(from, to).map((row, i) => (
            <tr key={from + i}>{row.map((v, j) => <td key={j} className={`${section.columns[j].right ? "r" : ""} ${SHORT.test(String(v)) ? "short" : ""}`}>{v}</td>)}</tr>
          ))}
          {!section.rows.length && <tr><td colSpan={section.columns.length}>គ្មានទិន្នន័យ</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

function SheetFoot({ page, pages }: { page: number; pages: number }) {
  return <p className="sheet-foot">ទំព័រ {page} / {pages}</p>;
}
