"use client";

import { CalendarDays } from "lucide-react";
import { cn, formatDate } from "@/lib/utils";

type Props = { id?: string; value: string; onChange: (v: string) => void; label?: string; invalid?: boolean; max?: string; className?: string };

/** The phone's or browser's own date picker, with the date always shown as 28-Dec-2026. */
export function DateInput({ id, value, onChange, label, invalid, max, className }: Props) {
  return (
    <span className={cn("relative block min-w-40", className)}>
      <input
        id={id} type="date" aria-label={label} aria-invalid={invalid} value={value} max={max} onChange={(e) => onChange(e.target.value)} className="field date-native [&::-webkit-calendar-picker-indicator]:opacity-0"
        onClick={(e) => {
          try {
            e.currentTarget.showPicker();
          } catch {
            // Older browsers open the picker from the keyboard or the icon only.
          }
        }}
      />
      <span aria-hidden className={cn("pointer-events-none absolute inset-0 flex items-center justify-between px-3", !value && "text-muted-foreground")}>
        {value ? formatDate(value) : "dd-mmm-yyyy"} <CalendarDays className="size-4 text-muted-foreground" />
      </span>
    </span>
  );
}
