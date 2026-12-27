"use client";

import { useState, type ReactNode } from "react";
import { checkoutTools } from "@/lib/actions";
import { ActionForm } from "./action-form";
import { Picker, type Option } from "./picker";

export function CheckoutForm({ tools, initial, children }: { tools: Option[]; initial?: number; children: ReactNode }) {
  const [chosen, setChosen] = useState<Option[]>(tools.filter((t) => t.id === initial));
  return (
    <ActionForm action={checkoutTools} submit="រក្សាទុកការបើកចេញ">
      <section className="card">
        <h2 className="mb-3">គ្រឿងម៉ូទ័រ</h2>
        <Picker
          label="ជ្រើសរើសគ្រឿងម៉ូទ័រ"
          options={tools.filter((t) => !chosen.some((c) => c.id === t.id))}
          value={null}
          onChange={(o) => o && setChosen((c) => [...c, o])}
          placeholder="វាយលេខកូដ ឬឈ្មោះ ដើម្បីបន្ថែម"
        />
        <ul className="mt-3 divide-y divide-line">
          {chosen.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-3 py-2">
              <span className="min-w-0 break-words">{t.label}</span>
              <input type="hidden" name="tool_id" value={t.id} />
              <button type="button" className="btn" onClick={() => setChosen((c) => c.filter((x) => x.id !== t.id))}>
                ដកចេញ
              </button>
            </li>
          ))}
          {!chosen.length && <li className="py-2 text-soft">មិនទាន់ជ្រើសរើសគ្រឿងម៉ូទ័រ</li>}
        </ul>
      </section>
      <section className="card">
        <h2 className="mb-3">អ្នកយកប្រើ</h2>
        {children}
      </section>
    </ActionForm>
  );
}
