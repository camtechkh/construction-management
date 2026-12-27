"use client";

import { useState } from "react";
import { FONT_SIZES, fontPercent } from "@/lib/font-size";

/** Text size control. Every size in the app is in rem, so changing the root scales it all. */
export function FontSize() {
  const [size, setSize] = useState<number | null>(null);

  function step(by: number) {
    const now = size ?? fontPercent(document.documentElement.style.fontSize.replace("%", ""));
    const next = FONT_SIZES[Math.min(FONT_SIZES.length - 1, Math.max(0, FONT_SIZES.indexOf(now) + by))];
    document.documentElement.style.fontSize = `${next}%`;
    document.cookie = `fs=${next}; path=/; max-age=31536000; samesite=lax`;
    setSize(next);
  }

  const button = "min-h-10 flex-1 border border-white/40 px-3 hover:bg-white/10 disabled:opacity-40";
  return (
    <div role="group" aria-label="ទំហំអក្សរ" className="flex items-stretch">
      <button type="button" className={`${button} rounded-l-md text-sm`} disabled={size === FONT_SIZES[0]} onClick={() => step(-1)}>
        អក្សរតូច −
      </button>
      <button type="button" className={`${button} rounded-r-md border-l-0`} disabled={size === FONT_SIZES.at(-1)} onClick={() => step(1)}>
        អក្សរធំ +
      </button>
    </div>
  );
}
