"use client";

import { AArrowDown, AArrowUp } from "lucide-react";
import { useState, useTransition } from "react";
import { setLang } from "@/lib/actions";
import { FONT_SIZES, fontPercent } from "@/lib/font-size";
import { useLang, useT } from "./i18n";

const group = "flex flex-1 items-stretch overflow-hidden rounded-md border border-current/40";
const button = "flex min-h-10 flex-1 items-center justify-center px-2.5 hover:bg-current/10 disabled:opacity-40";

/** Text size control. Every size in the app is in rem, so changing the root scales it all. */
export function FontSize() {
  const t = useT();
  const [size, setSize] = useState<number | null>(null);

  function step(by: number) {
    const now = size ?? fontPercent(document.documentElement.style.fontSize.replace("%", ""));
    const next = FONT_SIZES[Math.min(FONT_SIZES.length - 1, Math.max(0, FONT_SIZES.indexOf(now) + by))];
    document.documentElement.style.fontSize = `${next}%`;
    document.cookie = `fs=${next}; path=/; max-age=31536000; samesite=lax`;
    setSize(next);
  }

  return (
    <div role="group" aria-label={t("ទំហំអក្សរ")} className={group}>
      <button type="button" className={button} title={t("អក្សរតូច")} aria-label={t("អក្សរតូច")} disabled={size === FONT_SIZES[0]} onClick={() => step(-1)}>
        <AArrowDown aria-hidden className="size-5" />
      </button>
      <button type="button" className={`${button} border-l border-current/40`} title={t("អក្សរធំ")} aria-label={t("អក្សរធំ")} disabled={size === FONT_SIZES.at(-1)} onClick={() => step(1)}>
        <AArrowUp aria-hidden className="size-6" />
      </button>
    </div>
  );
}

export function LangSwitch() {
  const lang = useLang();
  const [pending, start] = useTransition();
  return (
    <div role="group" aria-label="ភាសា / Language" className={group}>
      {([["km", "ខ្មែរ"], ["en", "EN"]] as const).map(([code, label]) => (
        <button
          key={code}
          type="button"
          lang={code}
          aria-pressed={lang === code}
          disabled={pending}
          className={`${button} ${lang === code ? "bg-accent text-white hover:bg-accent" : ""}`}
          onClick={() => lang !== code && start(() => setLang(code))}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
