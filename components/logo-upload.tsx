"use client";

import { useT } from "@/components/i18n";
import { useRef, useState, useTransition } from "react";
import { saveLogo } from "@/lib/actions";
import { shrink } from "@/lib/shrink";

export function LogoUpload({ logo }: { logo: string | null }) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ bad: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  function send(file: File | null) {
    setMessage(null);
    start(async () => {
      const form = new FormData();
      if (file) {
        try {
          form.set("logo", await shrink(file, 480, "image/png"), "logo.png");
        } catch {
          setMessage({ bad: true, text: t("មិនអាចបើករូបភាពនេះបានទេ។ សូមប្រើ PNG ឬ JPG។") });
          return;
        }
      }
      const { error } = await saveLogo(form);
      setMessage(error ? { bad: true, text: error } : { bad: false, text: file ? t("បានប្ដូរ Logo ហើយ។") : t("បានលុប Logo ហើយ។") });
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="grid size-32 place-items-center rounded-lg border border-line bg-paper p-2 text-center text-sm text-soft">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {logo ? <img src={logo} alt={t("Logo បច្ចុប្បន្ន")} className="max-h-full max-w-full object-contain" /> : t("មិនទាន់មាន Logo")}
      </div>
      <div className="space-y-2">
        <input
          ref={input}
          type="file"
          accept="image/*"
          className="hidden"
          aria-label={t("រូប Logo")}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = ""; // so the same file can be picked again
            if (file) send(file);
          }}
        />
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-main" disabled={pending} onClick={() => input.current?.click()}>
            {pending ? t("កំពុងអាប់ឡូត…") : t("អាប់ឡូតរូប Logo")}
          </button>
          {logo && <button type="button" className="btn btn-bad" disabled={pending} onClick={() => send(null)}>{t("លុប Logo")}</button>}
        </div>
        <p className="text-sm text-soft">{t("PNG ឬ JPG។ ប្រព័ន្ធបង្រួមទំហំឱ្យដោយស្វ័យប្រវត្តិ។")}</p>
        {message && <p role="status" className={message.bad ? "text-bad" : "text-ok"}>{message.text}</p>}
      </div>
    </div>
  );
}
