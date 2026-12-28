"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { errorText, useT } from "@/components/shared/i18n";
import { Button } from "@/components/ui/button";
import { offline, type ActionResult } from "@/lib/errors";
import { loginAction, setupAction } from "@/modules/actions";

function useSubmit(run: (v: Record<string, string>) => Promise<ActionResult>, target: string) {
  const t = useT();
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const r = await run(Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>).catch(offline);
    if (r.ok) return router.replace(target);
    setError(errorText(t, r));
    setBusy(false);
  };
  return { onSubmit, busy, message: error && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-destructive">{error}</p> };
}
const Input = ({ name, label, type = "text", auto, hint }: { name: string; label: string; type?: string; auto?: string; hint?: string }) => (
  <label className="block">
    <span className="mb-1 block font-medium">{label}</span>
    <input name={name} type={type} required autoComplete={auto} autoCapitalize="none" className="field h-11" />
    {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
  </label>
);

export function LoginForm({ next }: { next: string }) {
  const t = useT();
  const f = useSubmit((v) => loginAction(v.username, v.password), next);
  return (
    <form onSubmit={f.onSubmit} className="space-y-4">
      {f.message}
      <Input name="username" label={t("f.username")} auto="username" />
      <Input name="password" label={t("f.password")} type="password" auto="current-password" />
      <Button className="h-11 w-full" disabled={f.busy}>{t("login.button")}</Button>
    </form>
  );
}

export function SetupForm() {
  const t = useT();
  const f = useSubmit((v) => setupAction(v as { name: string; username: string; password: string }), "/settings");
  return (
    <form onSubmit={f.onSubmit} className="space-y-4">
      <p>{t("setup.intro")}</p>
      {f.message}
      <Input name="name" label={t("f.fullName")} auto="name" />
      <Input name="username" label={t("f.username")} auto="username" hint={t("hint.username")} />
      <Input name="password" label={t("f.password")} type="password" auto="new-password" hint={t("hint.password")} />
      <Button className="h-11 w-full" disabled={f.busy}>{t("setup.button")}</Button>
    </form>
  );
}
