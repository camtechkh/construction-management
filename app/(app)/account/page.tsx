import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { PageHeader } from "@/components/ui";
import { changeOwnPassword } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { ROLE } from "@/lib/format";

export const metadata: Metadata = { title: "គណនីរបស់ខ្ញុំ" };

export default async function Account() {
  const user = await requireUser();
  return (
    <>
      <PageHeader title="គណនីរបស់ខ្ញុំ" sub={`${user.name} (${user.username}), ${ROLE[user.role]}`} />
      <section className="card max-w-md">
        <h2 className="mb-3">ប្ដូរពាក្យសម្ងាត់</h2>
        <ActionForm action={changeOwnPassword} submit="ប្ដូរពាក្យសម្ងាត់">
          <div>
            <label className="label" htmlFor="current">ពាក្យសម្ងាត់បច្ចុប្បន្ន</label>
            <input id="current" name="current" type="password" required autoComplete="current-password" className="input" />
          </div>
          <div>
            <label className="label" htmlFor="password">ពាក្យសម្ងាត់ថ្មី (យ៉ាងតិច 8 តួ)</label>
            <input id="password" name="password" type="password" minLength={8} required autoComplete="new-password" className="input" />
          </div>
        </ActionForm>
      </section>
    </>
  );
}
