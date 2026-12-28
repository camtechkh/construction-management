import { Building2, DatabaseZap, Image as ImageIcon, KeyRound, Languages, Settings, Users } from "lucide-react";
import type { ReactNode } from "react";
import { ActionForm } from "@/components/action-form";
import { Fold } from "@/components/change-form";
import Link from "@/components/link";
import { LogoUpload } from "@/components/logo-upload";
import { FontSize, LangSwitch } from "@/components/preferences";
import { PageHeader } from "@/components/ui";
import { addSampleData, changeOwnPassword, deleteSampleData, saveBusiness } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { getBusiness } from "@/lib/business";
import { query } from "@/lib/db";
import { ROLE } from "@/lib/format";
import { getT, pageTitle } from "@/lib/i18n";

export const generateMetadata = pageTitle("ការកំណត់");

function Panel({ icon: Icon, title, children }: { icon: typeof Settings; title: string; children: ReactNode }) {
  return (
    <section className="card">
      <h2 className="mb-4 flex items-center gap-2"><Icon aria-hidden className="size-6 text-accent" /> {title}</h2>
      {children}
    </section>
  );
}

export default async function SettingsPage() {
  const [t, user, b] = await Promise.all([getT(), requireUser(), getBusiness()]);
  const admin = user.role === "admin";
  const [{ sample }] = await query("SELECT EXISTS (SELECT 1 FROM users WHERE sample) AS sample");
  const company: [string, string, string | null, string?][] = [
    ["business_name", t("ឈ្មោះក្រុមហ៊ុន / អាជីវកម្ម"), b.name],
    ["warehouse_name", t("ឈ្មោះឃ្លាំង"), b.warehouse],
    ["phone", t("លេខទូរស័ព្ទ"), b.phone, "tel"],
    ["email", t("អ៊ីមែល"), b.email, "email"],
    ["tax_id", t("លេខអត្តសញ្ញាណកម្មសារពើពន្ធ (VAT TIN)"), b.taxId],
  ];
  return (
    <>
      <PageHeader icon={Settings} title={t("ការកំណត់")} sub={`${user.name} (${user.username}), ${t(ROLE[user.role])}`} />
      <div className="grid items-start gap-6 xl:grid-cols-2">
        {admin && (
          <Panel icon={Building2} title={t("ព័ត៌មានក្រុមហ៊ុន និងឃ្លាំង")}>
            <p className="mb-4 text-soft">{t("បង្ហាញលើម៉ឺនុយ ទំព័រចូលគណនី និងក្បាលឯកសារដែលទាញចេញ។")}</p>
            <ActionForm action={saveBusiness} submit={t("រក្សាទុក")}>
              <div className="grid gap-4 sm:grid-cols-2">
                {company.map(([key, label, value, type], i) => (
                  <div key={key} className={i === 0 ? "sm:col-span-2" : ""}>
                    <label className="label" htmlFor={key}>{label} {i === 0 && <span className="text-bad">*</span>}</label>
                    <input id={key} name={key} type={type ?? "text"} required={i === 0} maxLength={120} defaultValue={value ?? ""} className="input" />
                  </div>
                ))}
                <div className="sm:col-span-2">
                  <label className="label" htmlFor="address">{t("អាសយដ្ឋាន")}</label>
                  <textarea id="address" name="address" rows={2} maxLength={300} defaultValue={b.address ?? ""} className="input" />
                </div>
              </div>
            </ActionForm>
          </Panel>
        )}
        <div className="space-y-6">
          <Panel icon={Languages} title={t("ភាសា និងទំហំអក្សរ")}>
            <div className="flex max-w-sm gap-3"><LangSwitch /><FontSize /></div>
          </Panel>
          {admin && (
            <Panel icon={ImageIcon} title="Logo">
              <LogoUpload logo={b.logo} />
            </Panel>
          )}
          {admin && (
            <div id="sample">
              <Panel icon={DatabaseZap} title={t("ទិន្នន័យគំរូ")}>
                {sample ? (
                  <>
                    <p className="mb-4">{t("ប្រព័ន្ធកំពុងមានទិន្នន័យគំរូ។ សូមលុបវា មុនចាប់ផ្ដើមប្រើពិតប្រាកដ។")}</p>
                    <Fold title={t("លុបទិន្នន័យគំរូ")}>
                      <p>{t("ទិន្នន័យគំរូទាំងអស់នឹងត្រូវលុប រួមទាំងអ្វីដែលបានបញ្ចូលលើសម្ភារៈ និងគ្រឿងម៉ូទ័រគំរូ។ ទិន្នន័យពិតរបស់អ្នកនៅដដែល។")}</p>
                      <ActionForm action={deleteSampleData} submit={t("លុបទិន្នន័យគំរូ")} submitClass="btn btn-bad" />
                    </Fold>
                  </>
                ) : (
                  <>
                    <p className="mb-4">{t("បញ្ចូលឧទាហរណ៍ក្នុងគ្រប់តារាង៖ សម្ភារៈ 12 មុខ គ្រឿងម៉ូទ័រ 8 គ្រឿង ការដ្ឋាន ការចេញចូល ការយកប្រើ និងសំណើ។ អាចលុបចេញវិញបានគ្រប់ពេល។")}</p>
                    <ActionForm action={addSampleData} submit={t("បញ្ចូលទិន្នន័យគំរូ")} />
                  </>
                )}
              </Panel>
            </div>
          )}
          <Panel icon={KeyRound} title={t("ប្ដូរពាក្យសម្ងាត់")}>
            <ActionForm action={changeOwnPassword} submit={t("ប្ដូរពាក្យសម្ងាត់")}>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="current">{t("ពាក្យសម្ងាត់បច្ចុប្បន្ន")}</label>
                  <input id="current" name="current" type="password" required autoComplete="current-password" className="input" />
                </div>
                <div>
                  <label className="label" htmlFor="password">{t("ពាក្យសម្ងាត់ថ្មី (យ៉ាងតិច 8 តួ)")}</label>
                  <input id="password" name="password" type="password" minLength={8} required autoComplete="new-password" className="input" />
                </div>
              </div>
            </ActionForm>
          </Panel>
          {admin && <Link className="btn" href="/users"><Users aria-hidden /> {t("អ្នកប្រើប្រាស់")}</Link>}
        </div>
      </div>
    </>
  );
}
