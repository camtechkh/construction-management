"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { errorText, useT } from "@/components/shared/i18n";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { saveMasterAction } from "@/modules/actions";
import { offline } from "@/lib/errors";
import { MASTERS } from "@/modules/masters";
import type { MasterKey } from "@/types/defs";
import { Field, startValues } from "./field";
import { FileInput, type Uploaded } from "./file-input";

type Props = {
  master: MasterKey; open: boolean; onOpenChange: (open: boolean) => void; id?: string; parentId?: string; initial?: Record<string, unknown>;
  /** A change by staff is sent as a request and needs a reason. */
  asRequest?: boolean; onSaved?: (id?: string) => void;
};
const PHOTOS: MasterKey[] = ["material", "supplier", "project"];

export function MasterDialog({ master, open, onOpenChange, id, parentId, initial, asRequest, onSaved }: Props) {
  const t = useT();
  const router = useRouter();
  const def = MASTERS[master];
  const [values, setValues] = useState(() => startValues(def.fields, initial));
  const [reason, setReason] = useState("");
  const [files, setFiles] = useState<Uploaded[]>([]);
  const [error, setError] = useState<{ text: string; field?: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    e.stopPropagation(); // this dialog can be open on top of another form
    setBusy(true);
    setError(null);
    const r = await saveMasterAction({ key: master, id, parentId, values, reason, attachments: files.map((f) => f.id) }).catch(offline);
    setBusy(false);
    if (!r.ok) return setError({ text: errorText(t, r), field: r.field });
    toast.success(r.requested ? t("msg.requested", { no: r.no ?? "" }) : t("msg.saved"));
    onOpenChange(false);
    onSaved?.(r.id);
    router.refresh();
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-3xl" onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{t(id ? "editRecord" : "addRecord", { name: `@master.${master}` })}</DialogTitle>
          <DialogDescription>{asRequest ? t("hint.editRequest") : t("hint.required")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
            {def.fields.map((f) => <Field key={f.name} field={f} value={values[f.name]} onChange={(v) => setValues((o) => ({ ...o, [f.name]: v }))} error={error?.field === f.name ? error.text : undefined} canAdd={!parentId} />)}
          </div>
          {!id && PHOTOS.includes(master) && <FileInput files={files} onChange={setFiles} label={t(master === "material" ? "addPhoto" : "attachFiles")} />}
          {asRequest && (
            <label className="block"><span className="mb-1 block font-medium">{t("f.reason")} <span className="text-destructive">*</span></span><textarea className="field" value={reason} onChange={(e) => setReason(e.target.value)} aria-invalid={error?.field === "reason"} /></label>
          )}
          {error && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-destructive">{error.text}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" className="h-10" onClick={() => onOpenChange(false)}>{t("close")}</Button>
            <Button className="h-10" disabled={busy}>{t(asRequest ? "sendRequest" : "save")}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
