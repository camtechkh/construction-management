import { getT, pageTitle } from "@/lib/i18n";
import { ActionForm } from "@/components/action-form";
import { Fields } from "@/components/fields";
import { PageHeader } from "@/components/ui";
import { createRecord } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { fieldsForNew } from "@/lib/fields";

export const generateMetadata = pageTitle("បន្ថែមគ្រឿងម៉ូទ័រ");

export default async function New() {
  const t = await getT();
  await requireUser();
  return (
    <>
      <PageHeader title={t("បន្ថែមគ្រឿងម៉ូទ័រ")} sub={t("គ្រឿងម៉ូទ័រមួយ មានលេខកូដសម្គាល់មួយផ្ទាល់ខ្លួន។")} />
      <div className="card">
        <ActionForm action={createRecord.bind(null, "tool")} submit={t("រក្សាទុក")}>
          <Fields fields={fieldsForNew("tool")} />
        </ActionForm>
      </div>
    </>
  );
}
