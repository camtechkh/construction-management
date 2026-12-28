import { CompanyForm, SamplePanel } from "@/components/settings/forms";
import { PageHeader } from "@/components/shared/page-header";
import { requirePage } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { getSettings } from "@/lib/settings";
import { isEmpty } from "@/services/sample.service";

export default async function Page() {
  await requirePage("settings.manage");
  const [t, settings, empty] = await Promise.all([getT(), getSettings(), isEmpty()]);
  return (
    <div className="max-w-4xl">
      <PageHeader title={t("nav.settings")} />
      <CompanyForm settings={settings} />
      <SamplePanel on={settings.sampleData} empty={empty} />
    </div>
  );
}
