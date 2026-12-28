"use client";

import { FileText, Paperclip, X } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { errorText, useT } from "@/components/shared/i18n";
import { Button } from "@/components/ui/button";
import { shrink } from "@/lib/shrink";

export type Uploaded = { id: string; fileName: string; mimeType: string };

/** Sends files one by one. Photos are made smaller first, so they go up fast on a phone. */
export async function upload(file: File): Promise<Uploaded> {
  const photo = /^image\/(jpeg|png|webp|heic|heif)$/.test(file.type);
  const body = new FormData();
  if (photo && file.type !== "image/png") {
    const small = await shrink(file, 1600, "image/jpeg").catch(() => file);
    body.set("file", small, small === file ? file.name : file.name.replace(/\.\w+$/, "") + ".jpg");
  } else body.set("file", file.type === "image/png" && file.size > 1_500_000 ? await shrink(file, 1600, "image/png").catch(() => file) : file, file.name);
  const r = await fetch("/api/files", { method: "POST", body });
  const data = await r.json().catch(() => ({ ok: false, code: r.status === 413 ? "FILE_TOO_BIG" : "OFFLINE", params: { max: 4 } }));
  if (!data.ok) throw data;
  return data;
}

export function FileInput({ files, onChange, accept = "image/jpeg,image/png,image/webp,application/pdf,.xlsx,.xls", label }: { files: Uploaded[]; onChange: (f: Uploaded[]) => void; accept?: string; label?: string }) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const add = async (list: FileList | null) => {
    if (!list?.length) return;
    setBusy(true);
    let now = files;
    for (const f of list) {
      try {
        now = [...now, await upload(f)];
        onChange(now);
      } catch (e) {
        toast.error(`${f.name}: ${errorText(t, e as never)}`);
      }
    }
    setBusy(false);
    if (input.current) input.current.value = "";
  };
  return (
    <div className="space-y-2">
      <input ref={input} type="file" multiple accept={accept} className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => add(e.target.files)} />
      <Button type="button" variant="outline" className="h-10" disabled={busy} onClick={() => input.current?.click()}><Paperclip /> {busy ? t("uploading") : (label ?? t("attachFiles"))}</Button>
      <p className="text-xs text-muted-foreground">{t("hint.files")}</p>
      {files.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {files.map((f) => (
            <li key={f.id} className="flex items-center gap-2 rounded-md border bg-card p-1 pr-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {f.mimeType.startsWith("image/") ? <img src={`/api/files/${f.id}`} alt="" className="size-10 rounded object-cover" /> : <FileText className="mx-1 size-6 text-muted-foreground" aria-hidden />}
              <span className="max-w-44 truncate">{f.fileName}</span>
              <button type="button" aria-label={`${t("remove")} ${f.fileName}`} className="grid size-8 place-items-center" onClick={() => onChange(files.filter((x) => x.id !== f.id))}><X className="size-4" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
