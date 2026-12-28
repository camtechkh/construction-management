"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { ImagePlus, Lock, LockOpen, Pencil, Plus, Trash2 } from "lucide-react";
import { DateInput } from "@/components/forms/date-input";
import { upload } from "@/components/forms/file-input";
import { Panel } from "@/components/shared/page-header";
import { ReasonDialog } from "@/components/shared/reason-dialog";
import { errorText, useT } from "@/components/shared/i18n";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { offline, type ActionError, type ActionResult } from "@/lib/errors";
import { ADMIN_ONLY, PERMISSIONS } from "@/lib/permissions";
import type { Settings } from "@/lib/settings";
import { addDays, formatDate } from "@/lib/utils";
import { changePasswordAction, closePeriodAction, depreciationAction, lockBooksAction, notificationSettingAction, openYearAction, readNotificationsAction, reopenPeriodAction, sampleAction, savePermissionsAction, saveSettingsAction, saveUserAction } from "@/modules/actions";

/** Runs an action, says how it went and shows the new state. */
export function useAction() {
  const t = useT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ActionError | null>(null);
  const run = async <T extends object>(fn: () => Promise<ActionResult<T>>, message?: string | ((r: T) => string)) => {
    setBusy(true);
    setError(null);
    const r = await fn().catch(offline);
    setBusy(false);
    if (r.ok) {
      toast.success(typeof message === "function" ? message(r as unknown as T) : (message ?? t("msg.saved")));
      router.refresh();
    } else {
      setError(r);
      toast.error(errorText(t, r));
    }
    return r.ok;
  };
  return { t, busy, error, run };
}
export function Labelled({ label, required, error, note, children, wide }: { label: string; required?: boolean; error?: string; note?: string; children: ReactNode; wide?: boolean }) {
  return (
    <label className={`block min-w-0 ${wide ? "sm:col-span-2" : ""}`}>
      <span className="mb-1 block font-medium">{label}{required && <span className="text-destructive"> *</span>}</span>
      {children}
      {(error || note) && <span className={`mt-1 block text-xs ${error ? "text-destructive" : "text-muted-foreground"}`}>{error ?? note}</span>}
    </label>
  );
}

export function CompanyForm({ settings }: { settings: Settings }) {
  const { t, busy, error, run } = useAction();
  const [v, setV] = useState(settings);
  const [logoBusy, setLogoBusy] = useState(false);
  const set = (k: keyof Settings, x: string | boolean) => setV((o) => ({ ...o, [k]: x }));
  const text = (k: keyof Settings, required = false, wide = false) => <Labelled key={k} wide={wide} label={t(`f.${k}`)} required={required} error={error?.field === k ? errorText(t, error) : undefined}><input className="field" value={String(v[k])} onChange={(e) => set(k, e.target.value)} /></Labelled>;
  const save = (e: FormEvent) => {
    e.preventDefault();
    const { sampleData: _s, booksLockedUntil: _b, ...rest } = v;
    void _s; void _b;
    run(() => saveSettingsAction(rest));
  };
  return (
    <form onSubmit={save} className="space-y-4">
      <Panel title={t("companyInfo")}>
        <div className="mb-4 flex flex-wrap items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {v.companyLogoId ? <img src={`/api/files/${v.companyLogoId}`} alt={t("logo")} className="size-24 rounded-md border bg-white object-contain p-1" /> : <span className="grid size-24 place-items-center rounded-md border text-muted-foreground"><ImagePlus className="size-8" aria-hidden /></span>}
          <div className="space-y-2">
            <label className="inline-flex h-10 items-center gap-2 rounded-md border bg-card px-4 font-medium hover:bg-accent has-focus-visible:ring-[3px]">
              <ImagePlus className="size-4" aria-hidden /> {logoBusy ? t("uploading") : t("chooseLogo")}
              <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={logoBusy} onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; setLogoBusy(true); try { set("companyLogoId", (await upload(f)).id); } catch (x) { toast.error(errorText(t, x as ActionError)); } setLogoBusy(false); }} />
            </label>
            {v.companyLogoId && <Button type="button" variant="ghost" className="ml-2 h-10 text-destructive" onClick={() => set("companyLogoId", "")}><Trash2 /> {t("remove")}</Button>}
            <p className="text-xs text-muted-foreground">{t("hint.logo")}</p>
          </div>
        </div>
        <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">{text("companyNameKh", true)}{text("companyNameEn", true)}{text("companyPhone")}{text("companyEmail")}{text("companyTaxNumber")}{text("companyAddress", false, true)}</div>
      </Panel>
      <Panel title={t("rules")}>
        <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
          {(["usefulLifeMonths", "residualPercent", "backupRetentionDays"] as const).map((k) => <Labelled key={k} label={t(`f.${k}`)} error={error?.field === k ? errorText(t, error) : undefined}><input inputMode="decimal" className="field" value={String(v[k])} onChange={(e) => set(k, e.target.value)} /></Labelled>)}
        </div>
        <label className="mt-4 flex items-start gap-3"><Switch checked={v.allowAdminOverride} onCheckedChange={(x) => set("allowAdminOverride", x)} /><span><span className="block font-medium">{t("f.allowAdminOverride")}</span><span className="text-muted-foreground">{t("hint.override")}</span></span></label>
      </Panel>
      <Button className="h-10" disabled={busy || logoBusy}>{t("save")}</Button>
    </form>
  );
}

export function SamplePanel({ on, empty }: { on: boolean; empty: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <Panel title={t("sample.title")} className="mt-4">
      <p className="mb-3 text-muted-foreground">{t(on ? "sample.on" : empty ? "sample.off" : "sample.used")}</p>
      {(on || empty) && <Button variant={on ? "destructive" : "outline"} className="h-10" onClick={() => setOpen(true)}>{on ? <Trash2 /> : <Plus />} {t(on ? "sample.remove" : "sample.insert")}</Button>}
      {open && <ReasonDialog title={t(on ? "sample.remove" : "sample.insert")} text={t(on ? "sample.confirmRemove" : "sample.confirmInsert")} button={t(on ? "sample.remove" : "sample.insert")} danger={on} reason="none" onClose={() => setOpen(false)} run={() => sampleAction(!on)} />}
    </Panel>
  );
}

export function PasswordForm() {
  const { t, busy, error, run } = useAction();
  const [old, setOld] = useState("");
  const [fresh, setFresh] = useState("");
  const wrong = (f: string) => (error?.field === f ? errorText(t, error) : undefined);
  return (
    <form className="max-w-md space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await run(() => changePasswordAction(old, fresh))) { setOld(""); setFresh(""); } }}>
      <Labelled label={t("f.oldPassword")} error={wrong("oldPassword")}><input type="password" autoComplete="current-password" className="field" required value={old} onChange={(e) => setOld(e.target.value)} /></Labelled>
      <Labelled label={t("f.newPassword")} error={wrong("newPassword")} note={t("hint.password")}><input type="password" autoComplete="new-password" className="field" required value={fresh} onChange={(e) => setFresh(e.target.value)} /></Labelled>
      <Button className="h-10" disabled={busy}>{t("changePassword")}</Button>
    </form>
  );
}

export function NotificationToggles({ types }: { types: { key: string; on: boolean }[] }) {
  const { t, busy, run } = useAction();
  return <ul>{types.map((x) => <li key={x.key}><label className="flex items-center justify-between gap-4 border-b py-3 last:border-0"><span>{t(`noteType.${x.key}`)}</span><Switch checked={x.on} disabled={busy} onCheckedChange={(on) => run(() => notificationSettingAction(x.key, on))} /></label></li>)}</ul>;
}
export function ReadAll() {
  const { t, busy, run } = useAction();
  return <Button variant="outline" className="h-10" disabled={busy} onClick={() => run(() => readNotificationsAction())}>{t("markAllRead")}</Button>;
}

type UserRow = { id: string; name: string; username: string; email: string | null; phone: string | null; role: string; status: string };
export function UserButton({ user }: { user?: UserRow }) {
  const { t, busy, error, run } = useAction();
  const [open, setOpen] = useState(false);
  const start = { name: user?.name ?? "", username: user?.username ?? "", email: user?.email ?? "", phone: user?.phone ?? "", role: user?.role ?? "STAFF", password: "", active: user ? user.status === "ACTIVE" : true };
  const [v, setV] = useState(start);
  const text = (k: "name" | "username" | "email" | "phone" | "password", required = false, note?: string) => (
    <Labelled label={t(`f.${k}`)} required={required} error={error?.field === k ? errorText(t, error) : undefined} note={note}><input className="field" type={k === "password" ? "password" : "text"} autoComplete={k === "password" ? "new-password" : "off"} autoCapitalize={k === "name" ? undefined : "none"} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></Labelled>
  );
  return (
    <>
      <Button variant={user ? "outline" : "default"} size={user ? "icon-sm" : "default"} className={user ? "" : "h-10"} aria-label={user ? `${t("edit")} ${user.name}` : undefined} onClick={() => { setV(start); setOpen(true); }}>{user ? <Pencil /> : <><Plus /> {t("addUser")}</>}</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader><DialogTitle>{user ? `${t("edit")} ${user.name}` : t("addUser")}</DialogTitle><DialogDescription>{t("hint.required")}</DialogDescription></DialogHeader>
          <form className="space-y-4" noValidate onSubmit={async (e) => { e.preventDefault(); if (await run(() => saveUserAction({ id: user?.id, ...v, email: v.email || undefined, phone: v.phone || undefined }))) setOpen(false); }}>
            <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
              {text("name", true)}{text("username", true)}{text("email")}{text("phone")}
              <Labelled label={t("f.role")} required><select className="field" value={v.role} onChange={(e) => setV({ ...v, role: e.target.value })}><option value="STAFF">{t("role.STAFF")}</option><option value="ADMIN">{t("role.ADMIN")}</option></select></Labelled>
              {text("password", !user, t(user ? "hint.keepPassword" : "hint.password"))}
              {user && <label className="flex items-center gap-3 sm:col-span-2"><Switch checked={v.active} onCheckedChange={(active) => setV({ ...v, active })} /> {t("canSignIn")}</label>}
            </div>
            {error && !error.field && <p role="alert" className="text-destructive">{errorText(t, error)}</p>}
            <div className="flex justify-end gap-2"><Button type="button" variant="outline" className="h-10" onClick={() => setOpen(false)}>{t("close")}</Button><Button className="h-10" disabled={busy}>{t("save")}</Button></div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function PermissionMatrix({ granted }: { granted: string[] }) {
  const { t, busy, run } = useAction();
  const [on, setOn] = useState(granted);
  return (
    <div>
      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="grid-table">
          <thead><tr><th>{t("permission")}</th><th className="text-center">{t("role.ADMIN")}</th><th className="text-center">{t("role.STAFF")}</th></tr></thead>
          <tbody>{PERMISSIONS.map((p) => { const fixed = ADMIN_ONLY.includes(p); return <tr key={p}><td>{t(`perm.${p}`)}</td><td className="text-center"><input type="checkbox" checked readOnly disabled aria-label={`${t("role.ADMIN")} ${t(`perm.${p}`)}`} className="size-5" /></td><td className="text-center"><input type="checkbox" disabled={fixed} checked={!fixed && on.includes(p)} aria-label={`${t("role.STAFF")} ${t(`perm.${p}`)}`} className="size-5 accent-primary" onChange={(e) => setOn(e.target.checked ? [...on, p] : on.filter((x) => x !== p))} /></td></tr>; })}</tbody>
        </table>
      </div>
      <Button className="mt-3 h-10" disabled={busy} onClick={() => run(() => savePermissionsAction(on))}>{t("savePermissions")}</Button>
    </div>
  );
}

// ----- Closing the books -----

export function LockForm({ locked, today }: { locked: string; today: string }) {
  const { t, busy, error, run } = useAction();
  const [date, setDate] = useState(locked);
  const [reason, setReason] = useState("");
  // Sunday ends the week; both are the last ones that are over, or today for the day itself.
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  const quick: [string, string][] = [["lock.day", today], ["lock.week", addDays(today, -(weekday || 7))], ["lock.month", addDays(`${today.slice(0, 7)}-01`, -1)]];
  const back = !date || date < locked;
  return (
    <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await run(() => lockBooksAction(date, reason))) setReason(""); }}>
      <p className="flex items-center gap-2 font-medium">{locked ? <Lock className="size-4" aria-hidden /> : <LockOpen className="size-4" aria-hidden />} {locked ? t("lock.now", { date: formatDate(locked) }) : t("lock.none")}</p>
      <div className="flex flex-wrap gap-2">{quick.map(([k, d]) => <Button key={k} type="button" variant={date === d ? "default" : "outline"} className="h-10" onClick={() => setDate(d)}>{t(k)} ({formatDate(d)})</Button>)}</div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-52"><span className="mb-1 block font-medium">{t("f.lockDate")}</span><DateInput label={t("f.lockDate")} value={date} max={today} onChange={setDate} /></div>
        {locked && back && <div className="w-72"><Labelled label={t("f.reason")} required error={error?.field === "reason" ? errorText(t, error) : undefined}><input className="field" value={reason} onChange={(e) => setReason(e.target.value)} /></Labelled></div>}
        <Button className="h-10" disabled={busy || date === locked}>{t(back && locked ? "lock.open" : "lock.close")}</Button>
        {locked && date && <Button type="button" variant="ghost" className="h-10" onClick={() => setDate("")}>{t("lock.clear")}</Button>}
      </div>
    </form>
  );
}
export function OpenYear({ year }: { year: number }) {
  const { t, busy, run } = useAction();
  return <Button variant="outline" className="h-10" disabled={busy} onClick={() => run(() => openYearAction(year))}><Plus /> {t("openYear", { year })}</Button>;
}
export function PeriodButtons({ id, name, closed, started }: { id: string; name: string; closed: boolean; started: boolean }) {
  const { t, busy, run } = useAction();
  const [open, setOpen] = useState<"close" | "reopen" | null>(null);
  if (!started) return null;
  return (
    <span className="inline-flex gap-1.5">
      {!closed && <Button size="sm" variant="outline" disabled={busy} onClick={() => run<{ count?: number }>(() => depreciationAction(id) as Promise<ActionResult<{ count?: number }>>, t("msg.done"))}>{t("runDepreciation")}</Button>}
      <Button size="sm" variant={closed ? "outline" : "default"} onClick={() => setOpen(closed ? "reopen" : "close")}>{t(closed ? "reopenPeriod" : "closePeriod")}</Button>
      {open === "close" && <ReasonDialog title={`${t("closePeriod")} ${name}`} text={t("confirmClose")} button={t("closePeriod")} reason="none" onClose={() => setOpen(null)} run={() => closePeriodAction(id)} />}
      {open === "reopen" && <ReasonDialog title={`${t("reopenPeriod")} ${name}`} text={t("confirmReopen")} button={t("reopenPeriod")} danger reason="required" onClose={() => setOpen(null)} run={(r) => reopenPeriodAction(id, r)} />}
    </span>
  );
}
