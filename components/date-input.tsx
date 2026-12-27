"use client";

import { useState } from "react";
import { day } from "@/lib/format";

type Props = { id?: string; name: string; required?: boolean; defaultValue?: string; label?: string };

/** The phone's or browser's own date picker, with the date shown as 27-Dec-2026. */
export function DateInput({ id, name, required, defaultValue = "", label }: Props) {
  const [value, setValue] = useState(defaultValue);
  return (
    <span className="relative block min-w-44">
      <input
        id={id}
        name={name}
        type="date"
        required={required}
        aria-label={label}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onClick={(e) => {
          try {
            e.currentTarget.showPicker();
          } catch {
            // Older browsers open the picker from the calendar icon only.
          }
        }}
        className="input date-native"
      />
      <span aria-hidden className={`pointer-events-none absolute inset-y-0 left-3 flex items-center text-base ${value ? "text-ink" : "text-soft"}`}>
        {value ? day(value) : "dd-mmm-yyyy"}
      </span>
    </span>
  );
}
