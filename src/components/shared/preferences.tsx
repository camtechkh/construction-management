"use client";

import { Languages, ALargeSmall } from "lucide-react";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { setPreference } from "@/modules/actions";
import { useT } from "./i18n";

export function Preferences({ size }: { size: string }) {
  const t = useT();
  const [busy, start] = useTransition();
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={t("textSize")} title={t("textSize")} disabled={busy}><ALargeSmall className="size-5" /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuRadioGroup value={size} onValueChange={(v) => start(() => setPreference("size", v))}>
            {["90", "100", "115", "130", "150"].map((v) => <DropdownMenuRadioItem key={v} value={v}>{v}%</DropdownMenuRadioItem>)}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <Button variant="ghost" className="px-2" disabled={busy} lang={t.locale === "km" ? "en" : "km"} onClick={() => start(() => setPreference("lang", t.locale === "km" ? "en" : "km"))}>
        <Languages className="size-5" aria-hidden /> {t.locale === "km" ? "English" : "ខ្មែរ"}
      </Button>
    </>
  );
}
