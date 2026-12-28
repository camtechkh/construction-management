"use client";

import { useT } from "@/components/i18n";
import { useRouter } from "next/navigation";
import { ArrowLeft, FileSpreadsheet, FileText, Image as ImageIcon, Printer } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Business } from "@/lib/business";
import type { PdfPage } from "@/lib/pdf";
import type { Report, Section } from "@/lib/reports";

// Portrait paper at 96 pixels per inch.
const PAPER = {
  A4: { width: 794, height: 1122, pad: 38, font: 12.5, points: { width: 595.28, height: 841.89 } },
  A5: { width: 559, height: 793, pad: 26, font: 10.5, points: { width: 419.53, height: 595.28 } },
} as const;
type Size = keyof typeof PAPER;

/** Dates, numbers and codes stay on one line. */
const SHORT = /^[\x21-\x7e]{1,12}$/;

type Part = { section: number; from: number; to: number };
type Layout = { size: Size; pages: Part[][]; widths: number[][] };

type Props = { report: Report; business: Business; printedAt: string; file: string; excel: string; full: boolean; go?: "image" | "pdf" };

export function PrintView({ report, business, printedAt, file, excel, full, go }: Props) {
  const t = useT();
  const router = useRouter();
  const [size, setSize] = useState<Size>("A4");
  const [layout, setLayout] = useState<Layout | null>(null);
  const [progress, setProgress] = useState("");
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

  const save = useCallback(
    async (as: "image" | "pdf") => {
      setProgress(t("កំពុងរៀបចំ…"));
      setError("");
      try {
        const [{ domToBlob }, { makePdf }] = await Promise.all([import("modern-screenshot"), import("@/lib/pdf")]);
        const nodes = [...sheets.current!.querySelectorAll<HTMLElement>(".sheet")];
        const scale = as === "pdf" ? 2.5 : 2;
        const pdf: PdfPage[] = [];
        for (const [i, node] of nodes.entries()) {
          setProgress(t("ទំព័រ {0} / {1}", i + 1, nodes.length));
          const type = as === "pdf" ? "image/jpeg" : "image/png";
          const blob = await domToBlob(node, { scale, type, quality: 0.9, backgroundColor: "#ffffff", style: { margin: "0", boxShadow: "none" } });
          if (as === "pdf") {
            const { width, height } = await createImageBitmap(blob);
            pdf.push({ jpeg: new Uint8Array(await blob.arrayBuffer()), width, height });
          } else {
            download(blob, `${file}-${size}${nodes.length > 1 ? `-${i + 1}` : ""}.png`);
            await new Promise((r) => setTimeout(r, 300)); // browsers drop downloads fired back to back
          }
        }
        if (as === "pdf") download(makePdf(pdf, PAPER[size].points), `${file}-${size}.pdf`);
      } catch {
        setError(t("មិនអាចបង្កើតឯកសារបានទេ។ សូមប្រើ «បោះពុម្ព» ជំនួស។"));
      }
      setProgress("");
    },
    [file, size, t],
  );

  // Opened from the picture or PDF button of a list: start as soon as the pages are laid out.
  const started = useRef(false);
  useEffect(() => {
    if (!ready || !go || started.current) return;
    started.current = true;
    save(go);
  }, [ready, go, save]);

  const style = { width: paper.width, padding: paper.pad, fontSize: paper.font };
  const head = <SheetHead report={report} business={business} printedAt={printedAt} />;

  return (
    <div className="min-h-dvh bg-[#dfe5e3] print:bg-white">
      <style>{`@page { size: ${size} portrait; margin: 0; }`}</style>
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-line bg-white p-3 print:hidden">
        <button className="btn" onClick={() => (history.length > 1 ? router.back() : router.push("/"))}><ArrowLeft aria-hidden /> {t("ត្រឡប់")}</button>
        <div role="group" aria-label={t("ទំហំក្រដាស")} className="flex">
          {(["A4", "A5"] as const).map((s) => (
            <button key={s} aria-pressed={s === size} className={`btn ${s === "A4" ? "rounded-r-none" : "rounded-l-none border-l-0"} ${s === size ? "bg-frame text-white" : ""}`} onClick={() => setSize(s)}>
              {s}{" "}{t("បញ្ឈរ")}
            </button>
          ))}
        </div>
        <button className="btn btn-main" disabled={!ready || !!progress} onClick={() => save("pdf")}><FileText aria-hidden /> PDF</button>
        <button className="btn btn-main" disabled={!ready || !!progress} onClick={() => save("image")}><ImageIcon aria-hidden /> {t("រូបភាព")}</button>
        <a className="btn" href={excel}><FileSpreadsheet aria-hidden /> Excel</a>
        <button className="btn" disabled={!ready} onClick={() => window.print()}><Printer aria-hidden /> {t("បោះពុម្ព")}</button>
        {progress && <span role="status" className="font-medium text-info">{progress}</span>}
        {ready && <span className="text-soft">{pages.length}{" "}{t("ទំព័រ")}</span>}
        {full && <p className="w-full text-sm text-warn">{t("បង្ហាញតែ 2,000 ជួរដំបូង។ សូមចម្រោះបញ្ជី ឬប្រើ Excel ដើម្បីបានទាំងអស់។")}</p>}
        {error && <p role="alert" className="w-full text-bad">{error}</p>}
      </div>

      <div aria-hidden className="h-0 overflow-hidden print:hidden">
        <div ref={measure} className="sheet" style={style}>
          {head}
          {sections.map((s, i) => <SheetTable key={i} section={s} from={0} to={s.rows.length} signatures={i === sections.length - 1 ? report.signatures : undefined} />)}
          <SheetFoot page={1} pages={1} />
        </div>
      </div>

      <div ref={sheets} className="space-y-4 overflow-x-auto p-4 print:space-y-0 print:overflow-visible print:p-0">
        {!ready && <p role="status" className="text-center">{t("កំពុងរៀបចំទំព័រ…")}</p>}
        {pages.map((parts, p) => (
          <div key={p} className="sheet mx-auto flex flex-col shadow-md print:shadow-none" style={{ ...style, height: paper.height }}>
            {head}
            {parts.map((part) => (
              <SheetTable key={part.section} section={sections[part.section]} from={part.from} to={part.to} widths={layout!.widths[part.section]} signatures={part.section === sections.length - 1 ? report.signatures : undefined} />
            ))}
            <SheetFoot page={p + 1} pages={pages.length} />
          </div>
        ))}
      </div>
    </div>
  );
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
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
  const t = useT();
  return (
    <div className="sheet-head">
      <div className="sheet-business">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {business.logo && <img src={business.logo} alt="" />}
        <div>
          <strong>{business.name}</strong>
          {business.warehouse && <p>{business.warehouse}</p>}
          {business.address && <p>{business.address}</p>}
          {(business.phone || business.email) && <p>{[business.phone, business.email].filter(Boolean).join(" | ")}</p>}
          {business.taxId && <p>VAT TIN: {business.taxId}</p>}
        </div>
        <p className="sheet-printed">{t("ថ្ងៃទាញចេញ")}<br />{printedAt}</p>
      </div>
      <p className="sheet-title">{report.title}</p>
      <p className="sheet-sub">{report.sub}</p>
      {report.info && (
        <dl className="sheet-info">{report.info.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      )}
    </div>
  );
}

function SheetTable({ section, from, to, widths, signatures }: { section: Section; from: number; to: number; widths?: number[]; signatures?: string[] }) {
  const t = useT();
  const last = to === section.rows.length;
  return (
    <div className="sheet-section">
      {section.heading && <p className="sheet-heading">{from > 0 ? t("{0} (ត)", section.heading) : section.heading}</p>}
      <table style={widths && { tableLayout: "fixed" }}>
        {widths && <colgroup>{widths.map((w, i) => <col key={i} style={{ width: w }} />)}</colgroup>}
        <thead>
          <tr>{section.columns.map((c, i) => <th key={i} className={c.right ? "r" : ""}>{c.label}</th>)}</tr>
        </thead>
        <tbody>
          {section.rows.slice(from, to).map((row, i) => (
            <tr key={from + i}>{row.map((v, j) => <td key={j} className={`${section.columns[j].right ? "r" : ""} ${SHORT.test(String(v)) ? "short" : ""}`}>{v}</td>)}</tr>
          ))}
          {!section.rows.length && <tr><td colSpan={section.columns.length}>{t("គ្មានទិន្នន័យ")}</td></tr>}
        </tbody>
        {last && section.totals && (
          <tfoot>
            {section.totals.map(([label, amount]) => (
              <tr key={label}><td colSpan={section.columns.length - 1} className="r">{label}</td><td className="r short">{amount}</td></tr>
            ))}
          </tfoot>
        )}
      </table>
      {last && signatures && <div className="sheet-sign">{signatures.map((s) => <p key={s}>{s}</p>)}</div>}
    </div>
  );
}

function SheetFoot({ page, pages }: { page: number; pages: number }) {
  const t = useT();
  return <p className="sheet-foot">{t("ទំព័រ")}{" "}{page} / {pages}</p>;
}
