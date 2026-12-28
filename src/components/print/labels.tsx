"use client";

import { useT } from "@/components/shared/i18n";
import { PAPER, Sheets } from "./sheets";

type Label = { id: string; code: string; name: string; serial: string; svg: string };
const PER_PAGE = 21;

/** Three across and seven down, the size of common A4 label paper. */
export function Labels({ labels, company, file }: { labels: Label[]; company: string; file: string }) {
  const t = useT();
  const pages = Array.from({ length: Math.ceil(labels.length / PER_PAGE) }, (_, i) => labels.slice(i * PER_PAGE, (i + 1) * PER_PAGE));
  return (
    <Sheets size="A4" pages={pages.length} ready={labels.length > 0} file={file}>
      {!labels.length && <p className="py-10 text-center">{t("empty")}</p>}
      {pages.map((page, p) => (
        <div key={p} className="sheet sheet-ink mx-auto grid grid-cols-3 grid-rows-7 shadow-md print:shadow-none" style={{ width: PAPER.A4.width, height: PAPER.A4.height, padding: "28px 22px", fontSize: 11.5 }}>
          {page.map((l) => (
            <div key={l.id} className="m-1 flex items-center gap-2 overflow-hidden border border-[#99a3b5] p-2 leading-snug">
              <div className="size-[104px] shrink-0 [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: l.svg }} />
              <div className="min-w-0"><p className="text-[0.85em]">{company}</p><p className="text-[1.35em] font-bold">{l.code}</p><p className="line-clamp-3">{l.name}</p>{l.serial && <p className="truncate text-[0.85em]">S/N {l.serial}</p>}</div>
            </div>
          ))}
        </div>
      ))}
    </Sheets>
  );
}
