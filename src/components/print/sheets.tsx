"use client";

import { ArrowLeft, FileSpreadsheet, FileText, Image as ImageIcon, Printer } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useT } from "@/components/shared/i18n";
import { Button } from "@/components/ui/button";
import type { PdfPage } from "@/lib/pdf";
import { cn } from "@/lib/utils";

// Portrait paper at 96 pixels per inch.
export const PAPER = {
  A4: { width: 794, height: 1122, pad: 38, font: 12.5, points: { width: 595.28, height: 841.89 } },
  A5: { width: 559, height: 793, pad: 26, font: 10.5, points: { width: 419.53, height: 595.28 } },
} as const;
export type Size = keyof typeof PAPER;

type Props = { size: Size; onSize?: (s: Size) => void; pages: number; ready: boolean; file: string; excel?: string; note?: string; go?: "image" | "pdf"; children: ReactNode };

/** The bar above the paper: print, or save what is drawn below as PDF or pictures. */
export function Sheets({ size, onSize, pages, ready, file, excel, note, go, children }: Props) {
  const t = useT();
  const router = useRouter();
  const sheets = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");

  const save = useCallback(
    async (as: "image" | "pdf") => {
      setProgress(t("working"));
      setError("");
      try {
        const [{ domToBlob }, { makePdf }] = await Promise.all([import("modern-screenshot"), import("@/lib/pdf")]);
        const nodes = [...sheets.current!.querySelectorAll<HTMLElement>(".sheet")];
        const pdf: PdfPage[] = [];
        for (const [i, node] of nodes.entries()) {
          setProgress(t("paper.page", { page: i + 1, pages: nodes.length }));
          const type = as === "pdf" ? "image/jpeg" : "image/png";
          const blob = await domToBlob(node, { scale: as === "pdf" ? 2.5 : 2, type, quality: 0.9, backgroundColor: "#ffffff", style: { margin: "0", boxShadow: "none" } });
          if (as === "pdf") {
            const { width, height } = await createImageBitmap(blob);
            pdf.push({ jpeg: new Uint8Array(await blob.arrayBuffer()), width, height });
          } else {
            download(blob, `${file}${nodes.length > 1 ? `-${i + 1}` : ""}.png`);
            await new Promise((r) => setTimeout(r, 300)); // browsers drop downloads fired back to back
          }
        }
        if (as === "pdf") download(makePdf(pdf, PAPER[size].points), `${file}.pdf`);
      } catch (e) {
        console.error(e);
        setError(t("paper.failed"));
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

  return (
    <div className="min-h-dvh bg-[#dde2ea] print:bg-white">
      <style>{`@page { size: ${size} portrait; margin: 0; }`}</style>
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b bg-card p-3 print:hidden">
        <Button variant="outline" className="h-10" onClick={() => (history.length > 1 ? router.back() : router.push("/"))}><ArrowLeft /> {t("back")}</Button>
        {onSize && (
          <div role="group" aria-label={t("paper.size")} className="flex">
            {(["A4", "A5"] as const).map((s) => <Button key={s} variant={s === size ? "default" : "outline"} aria-pressed={s === size} className={cn("h-10", s === "A4" ? "rounded-r-none" : "rounded-l-none border-l-0")} onClick={() => onSize(s)}>{s}</Button>)}
          </div>
        )}
        <Button className="h-10" disabled={!ready || !!progress} onClick={() => save("pdf")}><FileText /> PDF</Button>
        <Button className="h-10" disabled={!ready || !!progress} onClick={() => save("image")}><ImageIcon /> {t("picture")}</Button>
        {excel && <Button asChild variant="outline" className="h-10"><a href={excel} download><FileSpreadsheet /> Excel</a></Button>}
        <Button variant="outline" className="h-10" disabled={!ready} onClick={() => window.print()}><Printer /> {t("print")}</Button>
        <span role="status" className="text-muted-foreground">{progress || (ready ? t("paper.count", { count: pages }) : t("paper.preparing"))}</span>
        {note && <p className="w-full text-warn">{note}</p>}
        {error && <p role="alert" className="w-full text-destructive">{error}</p>}
      </div>
      <div ref={sheets} className="space-y-4 overflow-x-auto p-4 print:space-y-0 print:overflow-visible print:p-0">{children}</div>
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
