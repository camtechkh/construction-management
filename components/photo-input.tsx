"use client";

import { Camera, Trash2 } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { uploadPhoto } from "@/lib/actions";
import { shrink } from "@/lib/shrink";
import { useT } from "./i18n";

/** Uploads at once and keeps only the picture's number in the form; saving the form attaches it. */
export function PhotoInput({ name, defaultValue }: { name: string; defaultValue: number | null }) {
  const t = useT();
  const file = useRef<HTMLInputElement>(null);
  const [id, setId] = useState(defaultValue);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  const pick = (picked: File) =>
    start(async () => {
      setError("");
      try {
        const form = new FormData();
        form.set("full", await shrink(picked, 1200, "image/jpeg"), "full.jpg");
        form.set("thumb", await shrink(picked, 160, "image/jpeg"), "thumb.jpg");
        const result = await uploadPhoto(form);
        if (result.id) setId(result.id);
        else setError(result.error ?? "");
      } catch {
        setError(t("មិនអាចបើករូបភាពនេះបានទេ។ សូមប្រើ PNG ឬ JPG។"));
      }
    });

  return (
    <div className="flex flex-wrap items-center gap-4">
      <input type="hidden" name={name} value={id ?? ""} />
      <input
        ref={file}
        type="file"
        accept="image/*"
        className="hidden"
        aria-label={t("រូបភាព")}
        onChange={(e) => {
          const picked = e.target.files?.[0];
          e.target.value = "";
          if (picked) pick(picked);
        }}
      />
      <div className="grid size-32 place-items-center overflow-hidden rounded-lg border border-line bg-paper text-soft">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {id ? <img src={`/photo/${id}`} alt={t("រូបភាព")} className="size-full object-cover" /> : <Camera aria-hidden className="size-8" />}
      </div>
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn" disabled={pending} onClick={() => file.current?.click()}>
            <Camera aria-hidden /> {pending ? t("កំពុងអាប់ឡូត…") : id ? t("ប្ដូររូប") : t("ដាក់រូប")}
          </button>
          {id && (
            <button type="button" className="btn btn-bad" onClick={() => setId(null)}>
              <Trash2 aria-hidden /> {t("ដករូបចេញ")}
            </button>
          )}
        </div>
        {error && <p role="alert" className="text-bad">{error}</p>}
      </div>
    </div>
  );
}
