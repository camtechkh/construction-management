"use client";

import { Download, FileSpreadsheet, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Panel } from "@/components/shared/page-header";
import { errorText, useT } from "@/components/shared/i18n";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { offline, type ActionError, type ActionResult } from "@/lib/errors";
import { formatDateTime, formatNumber } from "@/lib/utils";
import { backupAction, confirmImportAction, restoreAction } from "@/modules/actions";
import type { RestoreReport } from "@/services/backup.service";
import { useAction } from "./forms";

const send = async (url: string, values: Record<string, string | File>) => {
  const body = new FormData();
  for (const [k, v] of Object.entries(values)) body.set(k, v);
  const r = await fetch(url, { method: "POST", body }).catch(() => null);
  return r ? r.json().catch(() => (r.status === 413 ? { ok: false, code: "FILE_TOO_BIG", params: { max: 4 } } : offline())) : offline();
};

export function ImportStart({ types }: { types: string[] }) {
  const t = useT();
  const router = useRouter();
  const file = useRef<HTMLInputElement>(null);
  const [type, setType] = useState(types[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const check = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    setError("");
    const r = await send("/api/import/check", { type, file: f });
    setBusy(false);
    if (file.current) file.current.value = "";
    if (!r.ok) return setError(errorText(t, r));
    router.push(`/settings/import?job=${r.id}`);
  };
  return (
    <Panel className="max-w-3xl">
      <ol className="space-y-5">
        <li><p className="mb-1 font-medium">1. {t("import.choose")}</p><select className="field max-w-sm" aria-label={t("import.choose")} value={type} onChange={(e) => setType(e.target.value)}>{types.map((x) => <option key={x} value={x}>{t(`import.${x}`)}</option>)}</select><p className="mt-1 text-xs text-muted-foreground">{t(["opening", "equipment"].includes(type) ? "import.asDocument" : "import.asRecords")}</p></li>
        <li><p className="mb-1 font-medium">2. {t("import.template")}</p><Button asChild variant="outline" className="h-10"><a href={`/api/import/template/${type}`} download><FileSpreadsheet /> {t("import.download")}</a></Button></li>
        <li>
          <p className="mb-1 font-medium">3. {t("import.upload")}</p>
          <input ref={file} type="file" accept=".xlsx" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => check(e.target.files?.[0])} />
          <Button className="h-10" disabled={busy} onClick={() => file.current?.click()}><Upload /> {t(busy ? "import.checking" : "import.chooseFile")}</Button>
          <p className="mt-1 text-xs text-muted-foreground">{t("import.nothingSaved")}</p>
        </li>
      </ol>
      {error && <p role="alert" className="mt-4 rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-destructive">{error}</p>}
    </Panel>
  );
}
export function ImportConfirm({ id, good }: { id: string; good: number }) {
  const { t, busy, run } = useAction();
  const router = useRouter();
  const go = async () => {
    let link = "";
    if (await run(() => confirmImportAction(id) as Promise<ActionResult<{ saved: number; link: string }>>, (r) => { link = r.link; return t("import.done", { count: r.saved }); })) router.push(link);
  };
  return <Button className="h-10" disabled={busy || !good} onClick={go}>{t(busy ? "working" : "import.confirm", { count: good })}</Button>;
}

export function BackupNow({ stored }: { stored: boolean }) {
  const { t, busy, run } = useAction();
  return (
    <>
      {stored && <Button className="h-10" disabled={busy} onClick={() => run(() => backupAction(), t("backup.done"))}>{t(busy ? "working" : "backup.now")}</Button>}
      <Button asChild variant={stored ? "outline" : "default"} className="h-10"><a href="/api/backup/now" download><Download /> {t("backup.download")}</a></Button>
    </>
  );
}

/** Restoring always starts with a test that changes nothing; only a file that passed can be put back. */
export function RestoreButton({ id, label }: { id?: string; label: string }) {
  const t = useT();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<RestoreReport | null>(null);
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const go = async (test: boolean) => {
    setBusy(true);
    setError("");
    const r = (id ? await restoreAction(id, test, word).catch(offline) : await send("/api/backup/restore", { file: file!, test: String(test), confirmation: word })) as ActionResult<{ report: RestoreReport }> | ActionError;
    setBusy(false);
    if (!r.ok) return setError(errorText(t, r));
    if (test) return setReport(r.report);
    toast.success(t("backup.restored"));
    setOpen(false);
    router.push("/login");
  };
  const start = () => { setReport(null); setWord(""); setError(""); setOpen(true); };
  return (
    <>
      <Button variant="outline" size={id ? "sm" : "default"} className={id ? "" : "h-10"} onClick={() => (id ? start() : input.current?.click())}>{label}</Button>
      {!id && <input ref={input} type="file" accept=".cwmsbackup" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) { setFile(f); start(); } e.target.value = ""; }} />}
      <Dialog open={open} onOpenChange={(o) => !busy && setOpen(o)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader><DialogTitle>{t("backup.restore")}</DialogTitle><DialogDescription>{t("backup.explain")}</DialogDescription></DialogHeader>
          {file && !id && <p className="font-medium">{file.name}</p>}
          {report && (
            <dl className="rounded-md border p-3">
              {[["backup.takenAt", formatDateTime(report.takenAt)], ["backup.rows", formatNumber(report.rows)], ["backup.balanced", t(report.balanced ? "yes" : "no")], ["backup.missing", formatNumber(report.missingFiles)]].map(([k, x]) => <div key={k} className="flex justify-between gap-4 border-b py-1 last:border-0"><dt>{t(k)}</dt><dd className="font-medium">{x}</dd></div>)}
            </dl>
          )}
          {report && <label className="block"><span className="mb-1 block font-medium">{t("backup.type")}</span><input className="field" autoCapitalize="characters" value={word} onChange={(e) => setWord(e.target.value)} placeholder="RESTORE" /></label>}
          {error && <p role="alert" className="text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" className="h-10" disabled={busy} onClick={() => setOpen(false)}>{t("close")}</Button>
            {report ? <Button variant="destructive" className="h-10" disabled={busy || word !== "RESTORE"} onClick={() => go(false)}>{t(busy ? "working" : "backup.restore")}</Button> : <Button className="h-10" disabled={busy} onClick={() => go(true)}>{t(busy ? "working" : "backup.test")}</Button>}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
