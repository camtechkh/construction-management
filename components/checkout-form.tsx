"use client";

import { useT } from "@/components/i18n";
import { useState, type ReactNode } from "react";
import { checkoutTools } from "@/lib/actions";
import { ActionForm } from "./action-form";
import { Picker, type Option } from "./picker";

export function CheckoutForm({ tools, initial, children }: { tools: Option[]; initial?: number; children: ReactNode }) {
  const t = useT();
  const [chosen, setChosen] = useState<Option[]>(tools.filter((t) => t.id === initial));
  return (
    <ActionForm action={checkoutTools} submit={t("រក្សាទុកការបើកចេញ")}>
      <section className="card">
        <h2 className="mb-3">{t("គ្រឿងម៉ូទ័រ")}</h2>
        <Picker
          label={t("ជ្រើសរើសគ្រឿងម៉ូទ័រ")}
          options={tools.filter((x) => !chosen.some((c) => c.id === x.id))}
          value={null}
          onChange={(o) => o && setChosen((c) => [...c, o])}
          placeholder={t("វាយលេខកូដ ឬឈ្មោះ ដើម្បីបន្ថែម")}
        />
        <ul className="mt-3 divide-y divide-line">
          {chosen.map((tool) => (
            <li key={tool.id} className="flex items-center justify-between gap-3 py-2">
              <span className="min-w-0 break-words">{tool.label}</span>
              <input type="hidden" name="tool_id" value={tool.id} />
              <button type="button" className="btn" onClick={() => setChosen((c) => c.filter((x) => x.id !== tool.id))}>
                {t("ដកចេញ")}
              </button>
            </li>
          ))}
          {!chosen.length && <li className="py-2 text-soft">{t("មិនទាន់ជ្រើសរើសគ្រឿងម៉ូទ័រ")}</li>}
        </ul>
      </section>
      <section className="card">
        <h2 className="mb-3">{t("អ្នកយកប្រើ")}</h2>
        {children}
      </section>
    </ActionForm>
  );
}
