"use client";

import { useT } from "@/components/i18n";
import { useState, type ReactNode } from "react";
import { saveSlip } from "@/lib/actions";
import { ActionForm } from "./action-form";
import { Picker, type Option } from "./picker";

export type MaterialOption = Option & { unit: string; qty: number };
type Line = { key: number; material: MaterialOption | null };

export function SlipForm({
  type,
  materials,
  initial,
  children,
}: {
  type: "in" | "out";
  materials: MaterialOption[];
  initial?: number;
  children: ReactNode;
}) {
  const t = useT();
  const [lines, setLines] = useState<Line[]>([{ key: 0, material: materials.find((m) => m.id === initial) ?? null }]);
  // One id per slip: if the same slip is ever sent twice, the database refuses the copy.
  const [slipId] = useState(() => crypto.randomUUID());
  const set = (key: number, material: MaterialOption | null) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, material } : l)));

  return (
    <ActionForm
      action={(state, form) => {
        form.set("slip_id", slipId);
        return saveSlip(type, state, form);
      }}
      submit={type === "in" ? t("រក្សាទុកការទទួលចូល") : t("រក្សាទុកការបើកចេញ")}
    >
      <section className="card">
        <h2 className="mb-3">{t("សម្ភារៈ")}</h2>
        <ul className="space-y-4">
          {lines.map(({ key, material }) => (
            <li key={key} className="grid grid-cols-[1fr_auto] gap-2 border-b border-line pb-4 items-end sm:flex">
              <div className="col-span-2 min-w-0 sm:flex-1">
                <Picker
                  label={t("សម្ភារៈ")}
                  options={materials.filter((m) => m.id === material?.id || !lines.some((l) => l.material?.id === m.id))}
                  value={material}
                  onChange={(o) => set(key, o as MaterialOption)}
                  placeholder={t("វាយឈ្មោះ ឬលេខកូដ")}
                />
                <input type="hidden" name="material_id" value={material?.id ?? ""} />
              </div>
              <div className="col-span-2 flex items-end gap-2">
                <label className="min-w-0 flex-1 text-sm text-soft sm:w-36">
                  {t("ចំនួន")}{material && ` (${material.unit})`}
                  <input
                    name="qty"
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min={0.001}
                    max={type === "out" ? material?.qty : undefined}
                    required
                    className="input text-ink"
                  />
                </label>
                {type === "in" && (
                  <label className="min-w-0 flex-1 text-sm text-soft sm:w-36">
                    {t("តម្លៃឯកតា ($)")}
                    <input
                      name="unit_price"
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min={0}
                      className="input text-ink"
                    />
                  </label>
                )}
              </div>
              <button
                type="button"
                className="btn"
                aria-label={t("ដកជួរនេះចេញ")}
                disabled={lines.length === 1}
                onClick={() => setLines((ls) => ls.filter((l) => l.key !== key))}
              >
                {t("ដកចេញ")}
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="btn mt-4"
          onClick={() => setLines((ls) => [...ls, { key: Math.max(...ls.map((l) => l.key)) + 1, material: null }])}
        >
          {t("បន្ថែមសម្ភារៈមួយជួរទៀត")}
        </button>
      </section>
      <section className="card">
        <h2 className="mb-3">{t("ព័ត៌មានប័ណ្ណ")}</h2>
        {children}
      </section>
    </ActionForm>
  );
}
