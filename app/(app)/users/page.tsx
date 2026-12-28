import { getT, pageTitle } from "@/lib/i18n";
import { Users } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { Badge, ExportBar, PageHeader } from "@/components/ui";
import { createUser, resetPassword, toggleUser } from "@/lib/actions";
import { requireAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import { ROLE } from "@/lib/format";

export const generateMetadata = pageTitle("អ្នកប្រើប្រាស់");

export default async function UsersPage() {
  const t = await getT();
  const admin = await requireAdmin();
  const users = await query("SELECT id, username, name, role, active FROM users WHERE NOT sample ORDER BY id");
  return (
    <>
      <PageHeader icon={Users} title={t("អ្នកប្រើប្រាស់")}>
        <ExportBar kind="users" />
      </PageHeader>
      <div className="space-y-6">
        <ul className="card divide-y divide-line py-1!">
          {users.map((u) => (
            <li key={u.id} className="py-3">
              <p className="font-medium">
                {u.name} <span className="font-normal text-soft">({u.username})</span> {!u.active && <Badge tone="muted">{t("បានបិទ")}</Badge>}
              </p>
              <p className="text-sm text-soft">{t(ROLE[u.role])}</p>
              {u.id !== admin.id && (
                <details className="mt-1">
                  <summary className="link">{t("គ្រប់គ្រងគណនី")}</summary>
                  <div className="mt-3 flex flex-wrap items-end gap-6">
                    <ActionForm action={resetPassword.bind(null, u.id)} submit={t("ប្ដូរពាក្យសម្ងាត់")} submitClass="btn" className="flex flex-wrap items-end gap-2">
                      <div>
                        <label className="label" htmlFor={`pw-${u.id}`}>{t("ពាក្យសម្ងាត់ថ្មី")}</label>
                        <input id={`pw-${u.id}`} name="password" type="password" minLength={8} required autoComplete="new-password" className="input" />
                      </div>
                    </ActionForm>
                    <ActionForm action={toggleUser.bind(null, u.id)} submit={u.active ? t("បិទគណនី") : t("បើកគណនីវិញ")} submitClass={u.active ? "btn btn-bad" : "btn"} />
                  </div>
                </details>
              )}
            </li>
          ))}
        </ul>
        <section className="card">
          <h2 className="mb-3">{t("បន្ថែមអ្នកប្រើ")}</h2>
          <ActionForm key={users.length} action={createUser} submit={t("បង្កើតគណនី")}>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="name">{t("ឈ្មោះ")}</label>
                <input id="name" name="name" required className="input" />
              </div>
              <div>
                <label className="label" htmlFor="username">{t("ឈ្មោះគណនី (អក្សរឡាតាំង)")}</label>
                <input id="username" name="username" required autoComplete="off" autoCapitalize="none" className="input" />
              </div>
              <div>
                <label className="label" htmlFor="role">{t("តួនាទី")}</label>
                <select id="role" name="role" defaultValue="staff" className="input">
                  <option value="staff">{t(ROLE.staff)}</option>
                  <option value="admin">{t(ROLE.admin)}</option>
                </select>
              </div>
              <div>
                <label className="label" htmlFor="password">{t("ពាក្យសម្ងាត់ (យ៉ាងតិច 8 តួ)")}</label>
                <input id="password" name="password" type="password" minLength={8} required autoComplete="new-password" className="input" />
              </div>
            </div>
          </ActionForm>
        </section>
      </div>
    </>
  );
}
