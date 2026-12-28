import { getT } from "@/lib/i18n";
import type { ReactNode } from "react";
import type { User } from "@/lib/auth";
import { submitChange } from "@/lib/actions";
import type { Action } from "@/lib/changes";
import { query } from "@/lib/db";
import type { Entity } from "@/lib/fields";
import { ActionForm } from "./action-form";

type Props = { user: User; entity: Entity; id: number; action: Action; submit: string; children?: ReactNode };

/** Edit or delete form. Admin saves directly; staff must give a reason and wait for approval. */
export async function ChangeForm({ user, entity, id, action, submit, children }: Props) {
  const t = await getT();
  const staff = user.role !== "admin";
  const [pending] = await query(
    "SELECT 1 FROM change_requests WHERE entity = $1 AND entity_id = $2 AND status = 'pending'",
    [entity, id],
  );
  if (staff && pending) return <p className="text-warn">{t("ទិន្នន័យនេះមានសំណើសុំកែកំពុងរង់ចាំការអនុម័ត។")}</p>;
  const reasonId = `reason-${action}`;
  return (
    <ActionForm
      action={submitChange.bind(null, entity, id, action)}
      submit={staff ? t("ផ្ញើសំណើទៅអ្នកគ្រប់គ្រង") : submit}
      submitClass={action === "update" ? "btn btn-main" : "btn btn-bad"}
    >
      {children}
      {pending && <p className="text-warn">{t("ចំណាំ៖ មានសំណើសុំកែពីបុគ្គលិកកំពុងរង់ចាំលើទិន្នន័យនេះ។")}</p>}
      {staff && (
        <div>
          <label className="label" htmlFor={reasonId}>
            {t("មូលហេតុ")}{" "}<span className="text-bad">*</span>
          </label>
          <textarea id={reasonId} name="reason" required rows={2} className="input" />
          <p className="mt-1 text-sm text-soft">{t("ទិន្នន័យនឹងផ្លាស់ប្ដូរ បន្ទាប់ពីអ្នកគ្រប់គ្រងឃ្លាំងអនុម័ត។")}</p>
        </div>
      )}
    </ActionForm>
  );
}

/** Keeps destructive forms folded away until asked for. */
export function Fold({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="card">
      <summary className="font-medium">{title}</summary>
      <div className="mt-4 space-y-4">{children}</div>
    </details>
  );
}
