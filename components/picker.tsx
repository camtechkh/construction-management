"use client";

import { useT } from "@/components/i18n";
import { useId, useState } from "react";

export type Option = { id: number; label: string; sub?: string; photo?: number | null };

/** Type-to-search select, for lists too long to scroll through on a phone. */
export function Picker({
  options,
  value,
  onChange,
  placeholder,
  label,
}: {
  options: Option[];
  value: Option | null;
  onChange: (o: Option | null) => void;
  placeholder: string;
  label: string;
}) {
  const t = useT();
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const found = options.filter((o) => words.every((w) => o.label.toLowerCase().includes(w))).slice(0, 40);

  function choose(o: Option) {
    onChange(o);
    setText("");
    setOpen(false);
  }

  return (
    <div className="relative">
      <input
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && found[active] ? `${listId}-${active}` : undefined}
        autoComplete="off"
        className="input"
        placeholder={placeholder}
        value={open ? text : (value?.label ?? "")}
        onFocus={() => {
          setText("");
          setActive(0);
          setOpen(true);
        }}
        onBlur={() => setOpen(false)}
        onChange={(e) => {
          setText(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") setActive((a) => Math.min(a + 1, found.length - 1));
          else if (e.key === "ArrowUp") setActive((a) => Math.max(a - 1, 0));
          else if (e.key === "Escape") setOpen(false);
          else if (e.key === "Enter") {
            if (open && found[active]) choose(found[active]);
          } else return;
          e.preventDefault();
        }}
      />
      {open && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-md border border-line bg-white shadow-lg"
        >
          {found.map((o, i) => (
            <li
              key={o.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              className={`flex cursor-pointer items-center gap-3 px-3 py-2 ${i === active ? "bg-accent/10" : "hover:bg-paper"}`}
              // mousedown fires before the input loses focus and closes the list
              onMouseDown={(e) => {
                e.preventDefault();
                choose(o);
                (document.activeElement as HTMLElement)?.blur();
              }}
            >
              {o.photo && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/photo/${o.photo}?s=t`} alt="" loading="lazy" className="size-10 shrink-0 rounded border border-line object-cover" />
              )}
              <span className="min-w-0">
                {o.label}
                {o.sub && <span className="block text-sm text-soft">{o.sub}</span>}
              </span>
            </li>
          ))}
          {!found.length && <li className="px-3 py-2 text-soft">{t("រកមិនឃើញ")}</li>}
        </ul>
      )}
    </div>
  );
}
