"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/components/shared/i18n";
import type { Company, Paper, PaperSection } from "@/types/paper";
import { PAPER, Sheets, type Size } from "./sheets";

/** Dates, numbers and codes stay on one line. */
const SHORT = /^[\x21-\x7e]{1,16}$/;

type Part = { section: number; from: number; to: number };
type Layout = { size: Size; pages: Part[][]; widths: number[][] };
type Props = { paper: Paper; company: Company; printedAt: string; file: string; excel?: string; note?: string; go?: "image" | "pdf" };

export function PrintView({ paper, company, printedAt, file, excel, note, go }: Props) {
  const t = useT();
  const [size, setSize] = useState<Size>("A4");
  const [layout, setLayout] = useState<Layout | null>(null);
  const measure = useRef<HTMLDivElement>(null);
  const page = PAPER[size];
  const sections = paper.sections.map((s) => (size === "A5" ? narrow(s) : s));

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
  }, [size, paper]);

  const ready = layout?.size === size;
  const pages = ready ? layout.pages : [];
  const style = { width: page.width, padding: page.pad, fontSize: page.font };
  const head = <Head paper={paper} company={company} printedAt={printedAt} />;
  const ending = (section: number) => (section === sections.length - 1 ? { signatures: paper.signatures, notes: paper.notes } : {});
  return (
    <Sheets size={size} onSize={setSize} pages={pages.length} ready={ready} file={`${file}-${size}`} excel={excel} note={note} go={go}>
      <div aria-hidden className="h-0 overflow-hidden print:hidden">
        <div ref={measure} className="sheet-measure sheet-ink" style={style}>
          {head}
          {sections.map((s, i) => <Table key={i} section={s} from={0} to={s.rows.length} {...ending(i)} />)}
          <Foot page={1} pages={1} />
        </div>
      </div>
      {pages.map((parts, p) => (
        <div key={p} className="sheet sheet-ink mx-auto flex flex-col shadow-md print:shadow-none" style={{ ...style, height: page.height }}>
          {head}
          {parts.map((part) => <Table key={part.section} section={sections[part.section]} from={part.from} to={part.to} widths={layout!.widths[part.section]} {...ending(part.section)} />)}
          <Foot page={p + 1} pages={pages.length} />
        </div>
      ))}
      {!ready && <p role="status" className="text-center">{t("paper.preparing")}</p>}
    </Sheets>
  );
}

function narrow(s: PaperSection): PaperSection {
  const keep = <X,>(row: X[]) => row.filter((_, i) => !s.columns[i].minor);
  return { ...s, columns: keep(s.columns), rows: s.rows.map(keep), foot: s.foot && keep(s.foot) };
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
    // Everything in the section that is not a row: its heading, the column titles, totals and signatures.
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

function Head({ paper, company, printedAt }: { paper: Paper; company: Company; printedAt: string }) {
  const t = useT();
  return (
    <div className="sheet-head">
      <div className="sheet-company">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {company.logo && <img src={company.logo} alt="" />}
        <div>
          <strong>{company.name}</strong>
          {company.second && <p>{company.second}</p>}
          {company.address && <p>{company.address}</p>}
          {company.contact && <p>{company.contact}</p>}
          {company.taxNumber && <p>VAT TIN: {company.taxNumber}</p>}
        </div>
        <p className="sheet-printed">{t("printedAt")}<br />{printedAt}</p>
      </div>
      <p className="sheet-title">{paper.title}</p>
      <p className="sheet-sub">{paper.sub}</p>
      {!!paper.info?.length && <dl className="sheet-info">{paper.info.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
    </div>
  );
}

function Table({ section, from, to, widths, signatures, notes }: { section: PaperSection; from: number; to: number; widths?: number[]; signatures?: string[]; notes?: string }) {
  const t = useT();
  const last = to === section.rows.length;
  const cell = (v: string, j: number) => <td key={j} className={`${section.columns[j].right ? "r" : ""} ${SHORT.test(v) ? "short" : ""}`}>{v}</td>;
  return (
    <div className="sheet-section">
      {section.heading && <p className="sheet-heading">{section.heading}{from > 0 && ` (${t("continued")})`}</p>}
      {section.columns.length > 0 && (
        <table style={widths && { tableLayout: "fixed" }}>
          {widths && <colgroup>{widths.map((w, i) => <col key={i} style={{ width: w }} />)}</colgroup>}
          <thead><tr>{section.columns.map((c, i) => <th key={i} className={c.right ? "r" : ""}>{c.label}</th>)}</tr></thead>
          <tbody>
            {section.rows.slice(from, to).map((row, i) => <tr key={from + i}>{row.map(cell)}</tr>)}
            {!section.rows.length && !section.foot && <tr><td colSpan={section.columns.length}>{t("empty")}</td></tr>}
          </tbody>
          {last && (section.foot || section.totals) && (
            <tfoot>
              {section.foot && <tr>{section.foot.map(cell)}</tr>}
              {section.totals?.map(([label, amount]) => <tr key={label}><td colSpan={section.columns.length - 1} className="r">{label}</td><td className="r short">{amount}</td></tr>)}
            </tfoot>
          )}
        </table>
      )}
      {last && notes && <p className="mt-[0.8em] whitespace-pre-line">{notes}</p>}
      {last && signatures && <div className="sheet-sign">{signatures.map((s) => <p key={s}>{s}</p>)}</div>}
    </div>
  );
}
function Foot({ page, pages }: { page: number; pages: number }) {
  return <p className="sheet-foot">{useT()("paper.page", { page, pages })}</p>;
}
