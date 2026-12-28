"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { offline, type ActionResult } from "@/lib/errors";
import { errorText, useT } from "./i18n";

type Props = { title: string; text: string; button: string; danger?: boolean; reason: "required" | "optional" | "none"; reasonLabel?: string; children?: ReactNode; run: (reason: string) => Promise<ActionResult>; done?: (r: ActionResult) => void; onClose: () => void; success?: string };

/** Asks before anything that cannot simply be typed over again, with the reason when one is kept. */
export function ReasonDialog({ title, text, button, danger, reason, reasonLabel, children, run, done, onClose, success }: Props) {
  const t = useT();
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (reason === "required" && !value.trim()) return setError(t("err.REASON_NEEDED"));
    setBusy(true);
    setError("");
    const r = await run(value).catch(offline);
    setBusy(false);
    if (!r.ok) return setError(errorText(t, r));
    const asked = r as { requested?: boolean; no?: string };
    toast.success(asked.requested ? t("msg.requested", { no: asked.no ?? "" }) : (success ?? t("msg.done")));
    onClose();
    done?.(r);
    router.refresh();
  };
  return (
    <AlertDialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader className="text-left">
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{text}</AlertDialogDescription>
        </AlertDialogHeader>
        {children}
        {reason !== "none" && (
          <label className="block"><span className="mb-1 block font-medium">{reasonLabel ?? t("f.reason")}{reason === "required" && <span className="text-destructive"> *</span>}</span><textarea className="field" value={value} onChange={(e) => setValue(e.target.value)} maxLength={500} /></label>
        )}
        {error && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-destructive">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="outline" className="h-10" disabled={busy} onClick={onClose}>{t("back")}</Button>
          <Button variant={danger ? "destructive" : "default"} className="h-10" disabled={busy} onClick={go}>{busy ? t("working") : button}</Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
