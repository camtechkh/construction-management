import type { ReactNode } from "react";
import { Icon } from "@/components/shared/icons";
import { getT } from "@/lib/i18n";
import type { Settings } from "@/lib/settings";

export async function AuthCard({ settings, title, tools, children }: { settings: Settings; title: string; tools: ReactNode; children: ReactNode }) {
  const t = await getT();
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-4">
      <div className="w-full max-w-md rounded-lg border bg-card">
        <div className="flex items-center gap-3 rounded-t-lg bg-primary px-6 py-5 text-primary-foreground">
          <Icon name="logo" className="size-9 shrink-0" />
          <div>
            <p className="text-lg font-semibold">{t.nameOf({ nameKh: settings.companyNameKh, nameEn: settings.companyNameEn })}</p>
            <p>{t("app.name")}</p>
          </div>
        </div>
        <div className="space-y-4 p-6">
          <h1 className="text-xl font-semibold">{t(title)}</h1>
          {children}
        </div>
      </div>
      <div className="flex">{tools}</div>
    </main>
  );
}
