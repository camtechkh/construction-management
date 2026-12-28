"use client";

import { Download, FileSpreadsheet, FileText, Image as ImageIcon, Printer } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useT } from "@/components/shared/i18n";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

/** What is on screen, with the same filters: on A4 paper, as PDF, as pictures or in Excel. */
export function ExportMenu({ print, excel }: { print: string; excel?: string }) {
  const t = useT();
  const params = useSearchParams();
  const to = (base: string, go?: string) => {
    const p = new URLSearchParams(params);
    if (go) p.set("go", go);
    const s = p.toString();
    return s ? `${base}?${s}` : base;
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button variant="outline" className="h-10"><Download /> {t("export")}</Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        <DropdownMenuItem asChild><a href={to(print)}><Printer /> {t("print")} (A4)</a></DropdownMenuItem>
        <DropdownMenuItem asChild><a href={to(print, "pdf")}><FileText /> PDF</a></DropdownMenuItem>
        <DropdownMenuItem asChild><a href={to(print, "image")}><ImageIcon /> {t("picture")}</a></DropdownMenuItem>
        {excel && <DropdownMenuItem asChild><a href={to(excel)} download><FileSpreadsheet /> Excel</a></DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
