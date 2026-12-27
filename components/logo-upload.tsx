"use client";

import { useRef, useState, useTransition } from "react";
import { saveLogo } from "@/lib/actions";

const MAX = 480;

/** Shrinks any picture the browser can open to a small PNG, so photos straight from a phone work too. */
async function toPng(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const w = img.naturalWidth || MAX;
    const h = img.naturalHeight || MAX;
    const scale = Math.min(1, MAX / Math.max(w, h));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("empty"))), "image/png"));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function LogoUpload({ logo }: { logo: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ bad: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  function send(file: File | null) {
    setMessage(null);
    start(async () => {
      const form = new FormData();
      if (file) {
        try {
          form.set("logo", await toPng(file), "logo.png");
        } catch {
          setMessage({ bad: true, text: "មិនអាចបើករូបភាពនេះបានទេ។ សូមប្រើ PNG ឬ JPG។" });
          return;
        }
      }
      const { error } = await saveLogo(form);
      setMessage(error ? { bad: true, text: error } : { bad: false, text: file ? "បានប្ដូរ Logo ហើយ។" : "បានលុប Logo ហើយ។" });
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="grid size-32 place-items-center rounded-lg border border-line bg-paper p-2 text-center text-sm text-soft">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {logo ? <img src={logo} alt="Logo បច្ចុប្បន្ន" className="max-h-full max-w-full object-contain" /> : "មិនទាន់មាន Logo"}
      </div>
      <div className="space-y-2">
        <input
          ref={input}
          type="file"
          accept="image/*"
          className="hidden"
          aria-label="រូប Logo"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = ""; // so the same file can be picked again
            if (file) send(file);
          }}
        />
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-main" disabled={pending} onClick={() => input.current?.click()}>
            {pending ? "កំពុងអាប់ឡូត…" : "អាប់ឡូតរូប Logo"}
          </button>
          {logo && <button type="button" className="btn btn-bad" disabled={pending} onClick={() => send(null)}>លុប Logo</button>}
        </div>
        <p className="text-sm text-soft">PNG ឬ JPG។ ប្រព័ន្ធបង្រួមទំហំឱ្យដោយស្វ័យប្រវត្តិ។</p>
        {message && <p role="status" className={message.bad ? "text-bad" : "text-ok"}>{message.text}</p>}
      </div>
    </div>
  );
}
